"""Step 3: train one disease classifier for every crop at once, then test it.

The app always knows the crop (the farmer picks it), so at prediction time only
that crop's classes are allowed ("crop mask"). The answer is always exactly one
class: the highest-scoring one among the crop's classes.

Outputs (in tests/cv_eval/data/models/):
  onkur_leaf.pt / onkur_leaf.onnx   model weights
  labels.json                       class order + which crop each class belongs to
  test_report.json / test_report.md honest accuracy on held-out photo families

Run: venv-ml/bin/python -I tests/cv_eval/train/train.py [--epochs 12]
"""
import argparse, csv, json, time
from collections import Counter, defaultdict
from pathlib import Path

import timm
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision import transforms as T

HERE = Path(__file__).resolve().parent
PREP = HERE.parent / "data" / "prepared"
OUT = HERE.parent / "data" / "models"
MEAN, STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)


class Leaves(Dataset):
    def __init__(self, rows, cls_index, tf):
        self.rows, self.cls_index, self.tf = rows, cls_index, tf

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, i):
        r = self.rows[i]
        return self.tf(Image.open(PREP / r["path"]).convert("RGB")), self.cls_index[r["target"]]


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
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    dev = "mps" if torch.backends.mps.is_available() else "cpu"

    rows = list(csv.DictReader(open(PREP / "splits.csv")))
    classes = sorted({r["target"] for r in rows})
    cls_index = {c: i for i, c in enumerate(classes)}
    crop_of = {r["target"]: r["crop"] for r in rows}
    crop_mask = {c: torch.tensor([crop_of[k] == c for k in classes]) for c in set(crop_of.values())}
    part = {s: [r for r in rows if r["split"] == s] for s in ("train", "val", "test")}

    train_tf = T.Compose([
        T.RandomResizedCrop(args.size, scale=(0.45, 1.0)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(),
        T.RandomRotation(30), T.ColorJitter(0.3, 0.3, 0.25, 0.03), T.ToTensor(), T.Normalize(MEAN, STD)])
    eval_tf = T.Compose([T.Resize(args.size), T.CenterCrop(args.size), T.ToTensor(), T.Normalize(MEAN, STD)])

    # Balance classes: every class is drawn about equally often.
    counts = Counter(r["target"] for r in part["train"])
    weights = [1.0 / counts[r["target"]] for r in part["train"]]
    sampler = WeightedRandomSampler(weights, num_samples=min(len(weights), args.samples_per_epoch), replacement=True)
    dl_train = DataLoader(Leaves(part["train"], cls_index, train_tf), batch_size=args.batch, sampler=sampler,
                          num_workers=6, persistent_workers=True)
    dl = {s: DataLoader(Leaves(part[s], cls_index, eval_tf), batch_size=96, num_workers=4) for s in ("val", "test")}

    model = timm.create_model(args.arch, pretrained=True, num_classes=len(classes), drop_rate=0.3).to(dev)
    opt = torch.optim.AdamW(model.parameters(), lr=6e-4, weight_decay=0.02)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=6e-4, total_steps=args.epochs * len(dl_train), pct_start=0.15)
    lossf = nn.CrossEntropyLoss(label_smoothing=0.1)

    def balanced_acc(preds, rs):
        per = defaultdict(list)
        for p, r in zip(preds, rs):
            per[r["target"]].append(p == cls_index[r["target"]])
        return sum(sum(v) / len(v) for v in per.values()) / len(per)

    best = -1
    for ep in range(args.epochs):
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
        print(f"epoch {ep + 1:2d}/{args.epochs} loss {tot / n:.3f} val balanced acc {va:.3f} ({time.time() - t0:.0f}s)", flush=True)
        if va > best:
            best = va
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
                             for t in classes})
    json.dump(report, open(OUT / "test_report.json", "w"), indent=1)
    json.dump(dict(classes=classes, crop_of=crop_of, size=args.size, mean=MEAN, std=STD, arch=args.arch),
              open(OUT / "labels.json", "w"), indent=1)

    lines = ["# Onkur leaf model: held-out test accuracy", "",
             f"Model `{args.arch}` at {args.size} px. Test photos come from photo families never seen in training.", "",
             f"- Overall: **{report['test_overall']:.1%}**  |  class-balanced: **{report['test_balanced']:.1%}**", "",
             "| Crop | Accuracy |", "|---|---|"] + [f"| {c} | {a:.1%} |" for c, a in report["per_crop"].items()] + [
             "", "| Class | Accuracy | Test photos (families) | Most confused with |", "|---|---|---|---|"]
    for t in classes:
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
