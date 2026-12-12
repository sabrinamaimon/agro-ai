"""
Copy ONKUR's two classifiers into the web app for offline scanning (frontend/public/offline/).

Weights are stored as float16 and cast back to float32 when the browser loads the model, so the
download is half the size while every calculation still runs in float32. Run with the training
venv (needs onnx and onnxruntime) after export_to_app.py:

    venv-ml/bin/python tests/cv_eval/train/export_offline_models.py
"""
import json
import shutil
from pathlib import Path

import numpy as np
import onnx
from onnx import helper, numpy_helper, TensorProto

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "backend" / "models"
OUT = ROOT / "frontend" / "public" / "offline"

MODELS = {"leaf": ("onkur_leaf.onnx", "labels.json"), "organ": ("onkur_organ.onnx", "organ_labels.json")}


def half_weights(src: Path, dst: Path) -> None:
    m = onnx.load(str(src))
    g = m.graph
    keep, casts = [], []
    for init in g.initializer:
        arr = numpy_helper.to_array(init)
        if arr.dtype == np.float32 and arr.size >= 16:
            half = numpy_helper.from_array(arr.astype(np.float16), init.name + "__fp16")
            keep.append(half)
            casts.append(helper.make_node("Cast", [half.name], [init.name], to=TensorProto.FLOAT,
                                          name=init.name + "__cast"))
        else:
            keep.append(init)
    del g.initializer[:]
    g.initializer.extend(keep)
    nodes = casts + list(g.node)
    del g.node[:]
    g.node.extend(nodes)
    onnx.checker.check_model(m)
    onnx.save(m, str(dst))


def main() -> None:
    import onnxruntime as ort
    OUT.mkdir(parents=True, exist_ok=True)
    for which, (model, labels) in MODELS.items():
        dst = OUT / f"{which}.onnx"
        half_weights(SRC / model, dst)
        shutil.copy(SRC / labels, OUT / f"{which}_labels.json")
        # same output as the server's model on random input (float16 weights change logits only slightly)
        lab = json.loads((SRC / labels).read_text())
        x = np.random.default_rng(0).normal(size=(4, 3, lab["size"], lab["size"])).astype(np.float32)
        a = ort.InferenceSession(str(SRC / model)).run(None, {"image": x})[0]
        b = ort.InferenceSession(str(dst)).run(None, {"image": x})[0]
        print(f"{which}: {(SRC / model).stat().st_size / 1e6:.1f} MB -> {dst.stat().st_size / 1e6:.1f} MB, "
              f"max logit diff {np.abs(a - b).max():.4f}, same top-1 {np.mean(a.argmax(1) == b.argmax(1)):.0%}")


if __name__ == "__main__":
    main()
