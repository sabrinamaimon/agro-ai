"""
Trains a small head on frozen DINOv2 features (dino_features.py) and reports accuracy on our
held-out test split and on PlantDoc field photos (pd_test), with the same crop mask the app uses.

  --with-pd-train   also train on PlantDoc's train split (field photos); near-copies of PlantDoc
                    test photos (cosine >= 0.95) are dropped from it first

Run: venv-ml/bin/python -I tests/cv_eval/train/dino_head.py [--with-pd-train] [--save]
"""
import json
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

ROOT = Path(__file__).resolve().parents[3]
DINO = ROOT / "tests/cv_eval/data/dino"
LABELS = json.loads((ROOT / "tests/cv_eval/data/models/labels.json").read_text())
CLASSES = LABELS["classes"]
IDX = {c: i for i, c in enumerate(CLASSES)}
CROP_OF = LABELS["crop_of"]


def load(name):
    d = np.load(DINO / f"{name}.npz")
    keep = np.array([t in IDX for t in d["targets"]])
    return d["feats"][keep], np.array([IDX[t] for t in d["targets"][keep]]), d["crops"][keep], d["splits"][keep]


def crop_masks():
    crops = sorted(set(CROP_OF.values()))
    m = {c: torch.tensor([CROP_OF[k] == c for k in CLASSES]) for c in crops}
    return m


def accuracy(head, X, y, crops, masks, mu, sd):
    with torch.no_grad():
        logits = head((torch.from_numpy(X) - mu) / sd)
        for i, c in enumerate(crops):
            logits[i, ~masks[c]] = -1e9
        pred = logits.argmax(1).numpy()
    ok = pred == y
    per = {}
    for k in np.unique(y):
        per[CLASSES[k]] = float(ok[y == k].mean())
    return float(ok.mean()), float(np.mean(list(per.values()))), per


def main():
    X, y, crops, split = load("main")
    Xt, yt, ct, _ = load("pd_test")
    tr = split == "train"
    Xtr, ytr, ctr = X[tr], y[tr], crops[tr]
    if "--with-pd-train" in sys.argv:
        Xp, yp, cp, _ = load("pd_train")
        a = Xp / np.linalg.norm(Xp, axis=1, keepdims=True)
        b = Xt / np.linalg.norm(Xt, axis=1, keepdims=True)
        dup = (a @ b.T).max(1) >= 0.95
        print(f"PlantDoc train: {len(Xp)} photos, {dup.sum()} near-copies of test photos dropped")
        Xp, yp, cp = Xp[~dup], yp[~dup], cp[~dup]
        rep = 8                                   # field photos are few: weight them up
        Xtr = np.concatenate([Xtr] + [Xp] * rep)
        ytr = np.concatenate([ytr] + [yp] * rep)
        ctr = np.concatenate([ctr] + [cp] * rep)
    mu, sd = torch.from_numpy(Xtr.mean(0)), torch.from_numpy(Xtr.std(0) + 1e-6)
    masks = crop_masks()
    mask_tr = torch.stack([masks[c] for c in ctr])

    torch.manual_seed(0)
    head = nn.Sequential(nn.Dropout(0.2), nn.Linear(X.shape[1], 1024), nn.GELU(), nn.Dropout(0.3),
                         nn.Linear(1024, len(CLASSES)))
    opt = torch.optim.AdamW(head.parameters(), lr=1e-3, weight_decay=1e-2)
    Xtr_t = (torch.from_numpy(Xtr) - mu) / sd
    ytr_t = torch.from_numpy(ytr)
    # balanced: each class seen equally often
    w = 1.0 / np.bincount(ytr, minlength=len(CLASSES))[ytr]
    sampler = torch.utils.data.WeightedRandomSampler(torch.from_numpy(w), num_samples=len(ytr), replacement=True)
    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.1)
    epochs = 30
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=1e-3, total_steps=epochs * (len(ytr) // 512 + 1))
    val = split == "val"
    for ep in range(epochs):
        head.train()
        idx = torch.tensor(list(sampler))
        for i in range(0, len(idx), 512):
            b = idx[i:i + 512]
            xb = Xtr_t[b] + 0.05 * torch.randn(len(b), Xtr_t.shape[1])
            logits = head(xb).masked_fill(~mask_tr[b], -1e9)
            loss = loss_fn(logits, ytr_t[b])
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        if ep % 5 == 4 or ep == epochs - 1:
            head.eval()
            v = accuracy(head, X[val], y[val], crops[val], masks, mu, sd)
            f = accuracy(head, Xt, yt, ct, masks, mu, sd)
            print(f"epoch {ep + 1}: val {v[0]:.3f} (balanced {v[1]:.3f}) | PlantDoc field {f[0]:.3f}", flush=True)
    head.eval()
    te = split == "test"
    t = accuracy(head, X[te], y[te], crops[te], masks, mu, sd)
    f = accuracy(head, Xt, yt, ct, masks, mu, sd)
    print(f"\nTEST {t[0]:.4f} overall, {t[1]:.4f} balanced ({te.sum()} photos)")
    print(f"PlantDoc field {f[0]:.4f} ({len(yt)} photos)")
    per_crop = {}
    for c in sorted(set(crops[te])):
        m = crops[te] == c
        per_crop[c] = accuracy(head, X[te][m], y[te][m], crops[te][m], masks, mu, sd)[0]
    print({k: round(v, 3) for k, v in sorted(per_crop.items(), key=lambda x: x[1])})
    print({k: round(v, 2) for k, v in f[2].items()})
    if "--save" in sys.argv:
        torch.save({"head": head.state_dict(), "mu": mu, "sd": sd}, DINO / "head.pt")


if __name__ == "__main__":
    main()
