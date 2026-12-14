# ONKUR Disease Models: Model Card

ONKUR (অঙ্কুর) identifies crop diseases from a farmer's photo with two image classifiers trained by Team Gray Metrics on open Bangladeshi datasets. This page describes what the models are, what they were trained on, how well they do (including where they are weak), and the safety rules around them.

| | Leaf model | Fruit, stem & tuber model |
|---|---|---|
| Crops | 29 | 5 (potato tuber, tomato fruit, brinjal fruit, guava fruit, rice stem) |
| Classes | 143 (114 diseases and pests + healthy) | 27 (22 diseases and problems + healthy) |
| Training photos | 67,396 (17 Bangladeshi datasets + PlantDoc) | 20,949 (8 Bangladeshi datasets) |
| Held-out test accuracy | **90.5%** (9,876 photos; 91.0% averaged over classes) | **93.7%** (3,266 photos; 88.4% averaged over classes) |
| Photos from another source | **66%** on PlantDoc field photos (236 photos, never trained on) | **57%** on a potato dataset left out of training (8,863 photos) |
| Files | `backend/models/onkur_leaf.onnx`, `labels.json` | `backend/models/onkur_organ.onnx`, `organ_labels.json` |
| Size | 16.7 MB (8.4 MB float16 copy for the browser) | 16.1 MB (8.1 MB float16 copy) |

---

## 1. Architecture

* **Network:** EfficientNet-B0 (`timm` `efficientnet_b0.ra_in1k`, ImageNet-pretrained), fine-tuned end to end.
* **Input:** RGB, shorter side resized to 224 px, centre crop 224 × 224, ImageNet mean/std normalisation.
* **Inference:** ONNX, run with onnxruntime on the backend CPU (no GPU, no paid API). Each photo is scored twice (original and mirrored) and the logits averaged.
* **Crop mask:** the farmer picks the crop, and only that crop's classes can win. A rice photo can never be called a mango disease, and every scan gets one definite answer.
* **Part filter:** for the fruit, stem & tuber model only the classes of the chosen plant part are allowed (e.g. *Stem* → rice stem rot, potato blackleg).

## 2. How a scan is decided

```
photo + crop + plant part
        │
        ├─ Leaf ─────────────► leaf model
        ├─ Fruit / Stem / Root ► fruit, stem & tuber model
        └─ Auto-Detect ──────► both models
        │
   confident?  ──yes──► answer
        │ no (or both models ran)
        ▼
   vision LLM (Qwen via Groq) chooses among ALL of the crop's classes
   from our models, or answers "none of these"
        │
        ├─ a class  ─► answer (marked "model + vision")
        └─ none     ─► vision path names the problem; generic, safe advice only
```

Confidence thresholds below which vision double-checks:

| Case | Threshold |
|---|---|
| Leaf model, most crops | 60% |
| Leaf model, weak crops (cabbage, brinjal, tomato, bitter gourd, maize) | 90% |
| Fruit, stem & tuber model | 85% |
| Auto-Detect (both models ran) | always |

If the vision model is unavailable (no key, daily quota used up), the model's answer is kept; in Auto-Detect only when it is at least 60% sure.

**Disabled class:** *Brinjal white mold* is never answered. Its 57 training leaves show no visible mould, so a "yes" would be a guess.

## 3. Treatment safety

The models only name the problem. **Medicines never come from a model or an LLM.**

* Each class is linked to our verified disease database or to brands from the DAE Plant Protection Wing's *List of Registered Agricultural Pesticides*, at one of three levels:
  * **exact:** registered for that crop and pest; shown with its registration number.
  * **group:** registered for that pest on a related crop.
  * **ingredient:** the right active ingredient, with a note to check the pack label for the crop and dose.
* **Care-only classes** (13 in the fruit, stem & tuber model): problems a spray does not cure, such as tuber rots, scab, bruising, fruit cracking and fruit fly. These get specific care steps and **no chemical**.
* Pre-harvest interval (PHI) and dose come from the same verified source.
* The LLM only writes the explanation in simple Bengali, and is told not to name any chemical.

Per-class medicine tables: [`leaf_class_medicines.md`](leaf_class_medicines.md), [`organ_class_medicines.md`](organ_class_medicines.md).

## 4. Training data

All datasets are open (CC BY 4.0, except MangoLeafBD, CC BY-NC 3.0; ONKUR is free and non-commercial). Full author and DOI lists are in the [README](../README.md) and on the app's accuracy page.

* **Leaf model:** 17 Bangladeshi leaf datasets (VegHealth14, lentil, tea, Chapai vegetables, lemon, MangoLeafBD, papaya, RiceLeafDisease-BD5, jackfruit, BARI potato, betel, wheat, multi-crop, maize, BananaLSD, jute, guava), plus 1,024 field photos from PlantDoc's train split.
* **Fruit, stem & tuber model:** PotatoCare, Bogura potato (multi-view), DIU potato, TFDD tomato fruit, Netrokona tomato fruit, Netrokona rice stem, BrinjalFruitX, HSTU guava.
* **Only original photos:** where a dataset ships augmented copies, those were left out.

**Leak-free splits.** Many datasets contain the same leaf or fruit several times: rotated, flipped, recoloured, or shot from several sides. A random split would put a near-copy of a test photo in training and inflate accuracy. So before splitting:

1. Every photo is embedded with a pretrained network, averaged over 8 flips and rotations.
2. Photos with cosine similarity ≥ 0.91 inside one class become one *family* (leader clustering).
3. Bogura potato: photos taken less than 30 s apart are one tuber. HSTU guava: grouped by the original photo number in the file name.
4. Families, not photos, are split 70 / 15 / 15 into train, validation and test.

## 5. Training procedure

| Setting | Value |
|---|---|
| Optimiser | AdamW, weight decay 0.02 |
| Learning rate | 6e-4, one-cycle schedule (15% warm-up) |
| Loss | cross-entropy, label smoothing 0.1 |
| Batch / epoch | 48 photos; 25,000 class-balanced draws per epoch |
| Augmentation | random resized crop, flips, rotation ±30°, colour jitter; "strong" mode adds perspective tilt, blur, light changes and occlusion |
| Field photos (leaf v3) | PlantDoc train photos drawn for 40% of a class's samples; near-copies of PlantDoc test photos removed; 20% held out to choose the epoch |
| Epoch choice | best validation score (leaf v3: average of our validation split and PlantDoc held-out photos) |

Code: [`tests/cv_eval/train/`](../tests/cv_eval/train/) (`group_split.py`, `train.py`, `export_to_app.py`).

## 6. Evaluation

### 6.1 Held-out test split

Test photos come from families never seen in training.

* **Leaf model:** 90.5% overall. Strongest crops: mango, potato, wheat, radish, cauliflower and lemon (≥ 98.9%). Weakest: brinjal 64%, tomato 71%, cabbage 77%, maize 78%.
* **Fruit, stem & tuber model:** 93.7% overall. By crop: rice stem 99.3%, guava 99.2%, potato 92.7%, tomato 92.2%, brinjal 89.6%.

### 6.2 Photos from other sources (closer to the field)

| Test | Result |
|---|---|
| Leaf model on PlantDoc field test photos (busy backgrounds, other countries) | 36% before field training → **66%** after (v3) |
| Potato tuber model, Bogura dataset left out of training | **57%** (scab 7%, dry rot 69%, healthy 74%) |
| Potato tuber model, PotatoCare left out of training | 82% (likely optimistic: PotatoCare partly overlaps other sources) |

**What this means:** accuracy drops on photos unlike the training data. Two things limit the harm:

1. Confidence tracks correctness. On the unseen Bogura potatoes, answers above 85% confidence were 89% right. Below that, the vision model checks the photo or the app says it is not sure.
2. Treatment is conservative. No potato tuber problem gets a chemical, and model answers only ever show DAE-listed medicines.

### 6.3 Known weak classes

| Model | Class | Test accuracy | Note |
|---|---|---|---|
| Leaf | Brinjal white mold | 10% | disabled (never answered) |
| Leaf | Maize leaf blight / bacterial leaf streak | 43–45% | few photos; vision checks below 90% |
| Leaf | Cabbage black rot | 45% | vision checks below 90% |
| Leaf | Tomato early blight / bacterial spot | 57–58% | vision checks below 90% |
| Fruit | Tomato fruit mould / rot | 12% | mostly called target spot; only 2 test fruits |
| Fruit | Tomato late blight (fruit) | 50% | only 2 test photos |
| Tuber | Potato common scab on new sources | 5–7% | all scab training photos are one red variety |

Small classes resting on one to three distinct fruits or leaves have rough accuracy figures.

## 7. Offline use

Both models also run in the phone's browser (onnxruntime-web, WebAssembly) after one online visit:

* Weights are stored as float16 and computed in float32.
* On 60 test photos the browser gave the same answer as the server in 59 cases; the other was a plant-part setting. Each photo takes about 80 ms.
* Result cards are pre-built by the server's own code, so offline medicines match online ones.
* There is no vision check offline. Below the same threshold, the app says it is not sure and gives no medicine.

See [`frontend/src/services/offlineScan.js`](../frontend/src/services/offlineScan.js).

## 8. Limitations

* Trained mostly on close-up photos from Bangladeshi research datasets; whole-plant, blurry, night or very cluttered photos are less reliable.
* Only the listed crops and problems are recognised. Anything else goes to the vision path, which needs internet.
* One photo shows one problem; mixed infections are reported as the most likely single class.
* Not yet tested on a large set of farmers' own phone photos; the cross-source tests above are the best estimate so far.
* The app is decision support. When in doubt, it tells the farmer to consult the local Sub-Assistant Agriculture Officer (SAAO).

## 9. Reproduce

```bash
venv-ml/bin/python -I tests/cv_eval/train/group_split.py              # families + splits
venv-ml/bin/python -u -I tests/cv_eval/train/train.py --strong-aug --field --init <previous model>.pt   # leaf model v3
venv-ml/bin/python -u -I tests/cv_eval/train/train.py --data organ --out models_organ
venv-ml/bin/python -I tests/cv_eval/train/export_to_app.py            # copy into backend/
venv-ml/bin/python -I tests/cv_eval/train/export_offline_models.py    # browser copies
venv/bin/python -I tests/cv_eval/train/export_offline_cards.py        # offline result cards
```

Datasets are not stored in git (`tests/cv_eval/data/` is ignored). They are downloaded from their DOI pages listed in the README.
