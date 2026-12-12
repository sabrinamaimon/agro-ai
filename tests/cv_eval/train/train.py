"""Step 3: train one disease classifier for every crop at once, then test it.

The app always knows the crop (the farmer picks it), so at prediction time only
that crop's classes are allowed ("crop mask"). The answer is always exactly one
class: the highest-scoring one among the crop's classes.

Outputs (in tests/cv_eval/data/models/):
  onkur_leaf.pt / onkur_leaf.onnx   model weights
  labels.json                       class order + which crop each class belongs to
  test_report.json / test_report.md honest accuracy on held-out photo families

Run: venv-ml/bin/python -I tests/cv_eval/train/train.py [--epochs 12]

Field-robust round (v3): --field adds PlantDoc's train photos (field/web photos; near-copies of
PlantDoc test photos removed, 20% kept apart as field validation), --strong-aug uses heavier
augmentation, --init warm-starts from an earlier model, --out writes to another folder.
"""
import argparse, csv, json, random, time
from collections import Counter, defaultdict
from pathlib import Path

import timm
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision import transforms as T

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "data"
PREP = DATA / "prepared"
OUT = DATA / "models"
MEAN, STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)


class Leaves(Dataset):
    def __init__(self, rows, cls_index, tf):
        self.rows, self.cls_index, self.tf = rows, cls_index, tf
        self.root = PREP   # kept on the object: DataLoader workers re-import this module (PREP resets)

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, i):
        r = self.rows[i]
        return self.tf(Image.open(self.root / r["path"]).convert("RGB")), self.cls_index[r["target"]]


def masked_predict(logits, crops_of_batch, crop_mask):
    m = torch.stack([crop_mask[c] for c in crops_of_batch]).to(logits.device)
    return logits.masked_fill(~m, float("-inf")).argmax(1)


def evaluate(model, loader, rows, crop_mask, dev):
    model.eval()
    preds, k = [], 0
    with torch.no_grad():
        for x, _ in loader:
            crops = [rows[k + j]["crop"] for j in range(len(x))]
            k += len(x)
            logits = model(x.to(dev))
            logits = (logits + model(torch.flip(x.to(dev), (3,)))) / 2  # flip test-time average
            preds += masked_predict(logits, crops, crop_mask).cpu().tolist()
    return preds


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--arch", default="efficientnet_b0.ra_in1k")
    ap.add_argument("--size", type=int, default=224)
    ap.add_argument("--batch", type=int, default=48)
    ap.add_argument("--samples-per-epoch", type=int, default=25000,
                    help="images drawn (class-balanced) per epoch; a fresh draw every epoch")
    ap.add_argument("--out", default=None, help="output folder name under tests/cv_eval/data")
    ap.add_argument("--init", default=None, help="state dict to start from")
    ap.add_argument("--lr", type=float, default=6e-4)
    ap.add_argument("--field", action="store_true", help="add PlantDoc train photos")
    ap.add_argument("--field-share", type=float, default=0.4, help="share of a class's draws that are field photos")
    ap.add_argument("--strong-aug", action="store_true")
    ap.add_argument("--data", default="prepared", help="folder under tests/cv_eval/data (organ = fruit, stem, tuber)")
    ap.add_argument("--eval-only", action="store_true", help="skip training; test the saved model in --out")
    args = ap.parse_args()
    global OUT, PREP
    PREP = DATA / args.data
    if args.out:
        OUT = DATA / args.out
    OUT.mkdir(parents=True, exist_ok=True)
    dev = "mps" if torch.backends.mps.is_available() else "cpu"

    rows = list(csv.DictReader(open(PREP / "splits.csv")))
    classes = sorted({r["target"] for r in rows})
    cls_index = {c: i for i, c in enumerate(classes)}
    crop_of = {r["target"]: r["crop"] for r in rows}
    crop_mask = {c: torch.tensor([crop_of[k] == c for k in classes]) for c in set(crop_of.values())}
    part = {s: [r for r in rows if r["split"] == s] for s in ("train", "val", "test")}
    part["field_val"], part["field_test"] = [], []
    if args.field:
        import numpy as np
        pdt = np.load(DATA / "dino/pd_train.npz")
        pdv = np.load(DATA / "dino/pd_test.npz")
        a = pdt["feats"] / np.linalg.norm(pdt["feats"], axis=1, keepdims=True)
        b = pdv["feats"] / np.linalg.norm(pdv["feats"], axis=1, keepdims=True)
        dup = (a @ b.T).max(1) >= 0.95
        field = [dict(path=str(DATA / p), target=t, crop=c, split="field") for p, t, c, d
                 in zip(pdt["paths"], pdt["targets"], pdt["crops"], dup) if not d and t in cls_index]
        random.Random(0).shuffle(field)
        k = len(field) // 5
        part["field_val"], field_train = field[:k], field[k:]
        part["train"] = part["train"] + field_train
        part["field_test"] = [dict(path=str(DATA / p), target=t, crop=c, split="field_test")
                              for p, t, c in zip(pdv["paths"], pdv["targets"], pdv["crops"]) if t in cls_index]
        print(f"field photos: {len(field_train)} train, {k} validation, {len(part['field_test'])} test "
              f"({dup.sum()} near-copies of test photos dropped)", flush=True)

    train_tf = T.Compose([
        T.RandomResizedCrop(args.size, scale=(0.45, 1.0)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(),
        T.RandomRotation(30), T.ColorJitter(0.3, 0.3, 0.25, 0.03), T.ToTensor(), T.Normalize(MEAN, STD)])
    if args.strong_aug:   # phone photos: off-centre, tilted, blurred, odd light, partly hidden
        train_tf = T.Compose([
            T.RandomResizedCrop(args.size, scale=(0.2, 1.0), ratio=(0.6, 1.66)), T.RandomHorizontalFlip(),
            T.RandomVerticalFlip(), T.RandomApply([T.RandomRotation(40)], p=0.6),
            T.RandomPerspective(0.3, p=0.4), T.ColorJitter(0.45, 0.45, 0.35, 0.05),
            T.RandomApply([T.GaussianBlur(7, (0.1, 2.5))], p=0.35), T.RandomGrayscale(0.05),
            T.RandomAdjustSharpness(2, p=0.3), T.ToTensor(), T.Normalize(MEAN, STD),
            T.RandomErasing(p=0.35, scale=(0.02, 0.15))])
    eval_tf = T.Compose([T.Resize(args.size), T.CenterCrop(args.size), T.ToTensor(), T.Normalize(MEAN, STD)])

    # Balance classes: every class is drawn about equally often.
    counts = Counter(r["target"] for r in part["train"] if r["split"] != "field")
    fcounts = Counter(r["target"] for r in part["train"] if r["split"] == "field")

    def w(r):   # every class equally often; within a class with field photos, field_share of draws are field
        t, f = r["target"], args.field_share if fcounts[r["target"]] else 0.0
        return f / fcounts[t] if r["split"] == "field" else (1 - f) / counts[t]
    weights = [w(r) for r in part["train"]]
    sampler = WeightedRandomSampler(weights, num_samples=min(len(weights), args.samples_per_epoch), replacement=True)
    dl_train = DataLoader(Leaves(part["train"], cls_index, train_tf), batch_size=args.batch, sampler=sampler,
                          num_workers=6, persistent_workers=True)
    dl = {s: DataLoader(Leaves(part[s], cls_index, eval_tf), batch_size=96, num_workers=4)
          for s in ("val", "test", "field_val", "field_test") if part[s]}

    model = timm.create_model(args.arch, pretrained=args.init is None, num_classes=len(classes), drop_rate=0.3)
    if args.init:
        model.load_state_dict(torch.load(args.init, map_location="cpu"))
    model = model.to(dev)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.02)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=args.lr, total_steps=args.epochs * len(dl_train), pct_start=0.15)
    lossf = nn.CrossEntropyLoss(label_smoothing=0.1)

    def balanced_acc(preds, rs):
        per = defaultdict(list)
        for p, r in zip(preds, rs):
            per[r["target"]].append(p == cls_index[r["target"]])
        return sum(sum(v) / len(v) for v in per.values()) / len(per)

    best = -1
    for ep in range(0 if args.eval_only else args.epochs):
        model.train()
        t0, tot, n = time.time(), 0.0, 0
        for x, y in dl_train:
            x, y = x.to(dev), y.to(dev)
            loss = lossf(model(x), y)
            opt.zero_grad()
            loss.backward()
            opt.step()
            sched.step()
            tot, n = tot + loss.item() * len(x), n + len(x)
        va = balanced_acc(evaluate(model, dl["val"], part["val"], crop_mask, dev), part["val"])
        msg = f"epoch {ep + 1:2d}/{args.epochs} loss {tot / n:.3f} val balanced acc {va:.3f}"
        score = va
        if part["field_val"]:
            fv = evaluate(model, dl["field_val"], part["field_val"], crop_mask, dev)
            fa = sum(p == cls_index[r["target"]] for p, r in zip(fv, part["field_val"])) / len(fv)
            msg += f" | field val {fa:.3f}"
            score = 0.5 * va + 0.5 * fa          # choose the epoch that does well on both kinds of photo
        print(f"{msg} ({time.time() - t0:.0f}s)", flush=True)
        if score > best:
            best = score
            torch.save(model.state_dict(), OUT / "onkur_leaf.pt")

    model.load_state_dict(torch.load(OUT / "onkur_leaf.pt", map_location=dev))
    preds = evaluate(model, dl["test"], part["test"], crop_mask, dev)

    per = defaultdict(lambda: [0, 0])
    conf = defaultdict(Counter)
    for p, r in zip(preds, part["test"]):
        per[r["target"]][0] += p == cls_index[r["target"]]
        per[r["target"]][1] += 1
        conf[r["target"]][classes[p]] += 1
    per_crop = defaultdict(lambda: [0, 0])
    for t, (ok, tot) in per.items():
        per_crop[crop_of[t]][0] += ok
        per_crop[crop_of[t]][1] += tot
    fam_test = Counter(r["target"] for r in part["test"])
    fams = {t: len({r["family"] for r in part["test"] if r["target"] == t}) for t in classes}
    report = dict(arch=args.arch, size=args.size, best_val_balanced_acc=best,
                  test_overall=sum(v[0] for v in per.values()) / sum(v[1] for v in per.values()),
                  test_balanced=sum(v[0] / v[1] for v in per.values()) / len(per),
                  per_crop={c: v[0] / v[1] for c, v in sorted(per_crop.items())},
                  per_class={t: dict(acc=per[t][0] / per[t][1], test_images=fam_test[t], test_families=fams[t],
                                     confused_with={k: v for k, v in conf[t].most_common(3) if k != t})
                             for t in classes if t in per})   # a cross-dataset test may lack some classes
    if part["field_test"]:
        ft = evaluate(model, dl["field_test"], part["field_test"], crop_mask, dev)
        report["field_test"] = sum(p == cls_index[r["target"]] for p, r in zip(ft, part["field_test"])) / len(ft)
        print("FIELD TEST (PlantDoc)", f"{report['field_test']:.3f}", flush=True)
    json.dump(report, open(OUT / "test_report.json", "w"), indent=1)
    json.dump(dict(classes=classes, crop_of=crop_of, size=args.size, mean=MEAN, std=STD, arch=args.arch),
              open(OUT / "labels.json", "w"), indent=1)

    lines = ["# Onkur leaf model: held-out test accuracy", "",
             f"Model `{args.arch}` at {args.size} px. Test photos come from photo families never seen in training.", "",
             f"- Overall: **{report['test_overall']:.1%}**  |  class-balanced: **{report['test_balanced']:.1%}**", "",
             "| Crop | Accuracy |", "|---|---|"] + [f"| {c} | {a:.1%} |" for c, a in report["per_crop"].items()] + [
             "", "| Class | Accuracy | Test photos (families) | Most confused with |", "|---|---|---|---|"]
    for t in report["per_class"]:
        pc = report["per_class"][t]
        cw = ", ".join(f"{k} ({v})" for k, v in pc["confused_with"].items()) or "-"
        lines.append(f"| {t} | {pc['acc']:.1%} | {pc['test_images']} ({pc['test_families']}) | {cw} |")
    (OUT / "test_report.md").write_text("\n".join(lines) + "\n")

    model.eval().to("cpu")
    torch.onnx.export(model, torch.randn(1, 3, args.size, args.size), str(OUT / "onkur_leaf.onnx"),
                      input_names=["image"], output_names=["logits"], dynamic_axes={"image": {0: "n"}, "logits": {0: "n"}},
                      opset_version=17, dynamo=False)
    print("TEST overall", f"{report['test_overall']:.3f}", "balanced", f"{report['test_balanced']:.3f}")
    print(json.dumps(report["per_crop"], indent=1))


if __name__ == "__main__":
    main()
