"""
Builds backend/data/organ_classes.json: what the app needs to know about every class of the fruit,
stem and tuber model (same shape as leaf_classes.json), plus the part of the plant and, for
problems a spray does not cure (tuber rots, cracking, bruising, fruit fly), care advice instead.

Medicines: a class with its own entry in crop_disease_dataset.json uses it (db_id); otherwise
build_dae_medicines.py --classes organ adds DAE-registered brands where DAE lists this crop and
problem, or the active-ingredient choice in MEDICINES below (shown with a label-check note).

Run: venv-ml/bin/python -I tests/cv_eval/train/build_organ_classes.py
     venv-ml/bin/python -I tests/cv_eval/train/build_dae_medicines.py --classes organ
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SPLITS = ROOT / "tests/cv_eval/data/organ/splits.csv"
OUT = ROOT / "backend/data/organ_classes.json"

CROP = {"potato": ("আলু", "Potato"), "tomato": ("টমেটো", "Tomato"), "rice": ("ধান", "Rice"),
        "brinjal": ("বেগুন", "Brinjal"), "guava": ("পেয়ারা", "Guava")}
PART = {"tuber": ("কন্দ", "Tuber"), "fruit": ("ফল", "Fruit"), "stem": ("কাণ্ড", "Stem")}

TUBER_SEED_BN = "আক্রান্ত আলু বীজ হিসেবে লাগাবেন না; প্রত্যয়িত, সুস্থ বীজ আলু ব্যবহার করুন। "
TUBER_SEED_EN = "Do not plant affected tubers; use certified, healthy seed potatoes. "
STORE_BN = ("তোলার পর আলু বাছাই করে পচা ও কাটা আলু আলাদা করে ফেলে দিন। আলু ছায়ায় শুকিয়ে, ঠান্ডা ও বাতাস চলাচল করে এমন জায়গায় "
            "বা হিমাগারে রাখুন, মাঝে মাঝে বাছাই করুন। ")
STORE_EN = ("After harvest, sort out and discard rotten and cut tubers. Dry them in shade and keep them cool and well "
            "ventilated, or in cold storage, and sort them again from time to time. ")
NO_SPRAY_BN = "এটি পাতায় বা ফলে স্প্রে করে সারে না; বীজ ও মাটি শোধনের জন্য উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।"
NO_SPRAY_EN = "Spraying does not cure this; ask your local agriculture officer about seed and soil treatment."

# class id -> (name_bn, name_en, pathogen, cause_type, db_id or None, care (bn, en) or None)
# care is given for problems where a spray is the wrong answer; such classes get no medicine.
CLASSES = {
    "potato-tuber-healthy": ("সুস্থ আলু", "Healthy potato tuber", "", "healthy", None, None),
    "potato-tuber-dry-rot": ("আলুর শুকনো পচা রোগ", "Potato Dry Rot", "Fusarium spp.", "fungal", None, (
        TUBER_SEED_BN + STORE_BN + "তোলা, বহন ও রাখার সময় আলুর গায়ে যেন আঘাত না লাগে, কারণ ক্ষত দিয়েই ছত্রাক ঢোকে। " + NO_SPRAY_BN,
        TUBER_SEED_EN + STORE_EN + "Avoid wounding tubers while digging, carrying and storing, since the fungus enters through wounds. " + NO_SPRAY_EN)),
    "potato-tuber-common-scab": ("আলুর স্ক্যাব রোগ", "Potato Common Scab", "Streptomyces scabies", "bacterial", None, (
        TUBER_SEED_BN + "কন্দ গঠনের সময় (লাগানোর ৩-৮ সপ্তাহ) মাটি যেন শুকিয়ে না যায়, নিয়মিত হালকা সেচ দিন। জমিতে চুন ও কাঁচা গোবর "
        "দেবেন না, এতে রোগ বাড়ে। একই জমিতে বারবার আলু না করে শস্য পর্যায় মেনে চলুন। স্ক্যাব হওয়া আলু খাওয়া যায়, তবে বাজারদর কমে। " + NO_SPRAY_BN,
        TUBER_SEED_EN + "Keep the soil moist while tubers form (weeks 3-8 after planting) with regular light irrigation. Do not add "
        "lime or fresh manure, which favour scab. Rotate crops. Scabby tubers are safe to eat but sell for less. " + NO_SPRAY_EN)),
    "potato-tuber-black-scurf": ("আলুর কালো দাগ (ব্ল্যাক স্কার্ফ) রোগ", "Potato Black Scurf", "Rhizoctonia solani", "fungal", None, (
        TUBER_SEED_BN + "লাগানোর আগে বীজ আলু DAE-নিবন্ধিত ছত্রাকনাশক দিয়ে শোধন করুন (যেমন ব্ল্যাক স্কার্ফের জন্য নিবন্ধিত বীজ শোধক; মাত্রা "
        "উপসহকারী কৃষি কর্মকর্তার কাছ থেকে জেনে নিন)। ঠান্ডা ও ভেজা মাটিতে খুব গভীরে লাগাবেন না, আলু পরিপক্ব হলে দেরি না করে তুলুন। শস্য পর্যায় মেনে চলুন।",
        TUBER_SEED_EN + "Before planting, treat seed tubers with a DAE-registered seed-treatment fungicide for black scurf (ask your "
        "local agriculture officer for the product and dose). Do not plant too deep in cold, wet soil, and dig tubers soon after "
        "they mature. Rotate crops.")),
    "potato-blackleg": ("আলুর কালো পা (ব্ল্যাকলেগ) রোগ", "Potato Blackleg", "Pectobacterium / Dickeya spp.", "bacterial", None, (
        TUBER_SEED_BN + "আক্রান্ত গাছ কন্দসহ তুলে জমি থেকে দূরে নষ্ট করুন। জমিতে পানি জমতে দেবেন না, অতিরিক্ত সেচ দেবেন না। কাটা বীজ আলু "
        "লাগানোর আগে কাটা অংশ শুকিয়ে নিন। " + NO_SPRAY_BN,
        TUBER_SEED_EN + "Pull out affected plants with their tubers and destroy them away from the field. Avoid waterlogging and "
        "over-irrigation. Let cut seed pieces dry before planting. " + NO_SPRAY_EN)),
    "potato-tuber-brown-rot": ("আলুর বাদামি পচা (ব্যাকটেরিয়াজনিত ঢলে পড়া) রোগ", "Potato Brown Rot (Bacterial Wilt)",
                               "Ralstonia solanacearum", "bacterial", None, (
        TUBER_SEED_BN + "এই রোগ মাটি ও বীজ আলুবাহিত। আক্রান্ত গাছ ও আলু তুলে নষ্ট করুন, ওই জমিতে ২-৩ বছর আলু, টমেটো, বেগুন না করে ধান বা "
        "অন্য ফসল করুন। সেচের পানি আক্রান্ত জমি থেকে সুস্থ জমিতে যেতে দেবেন না। " + NO_SPRAY_BN,
        TUBER_SEED_EN + "The disease lives in soil and seed tubers. Remove and destroy affected plants and tubers; do not grow "
        "potato, tomato or brinjal on that land for 2-3 years (grow rice or another crop). Do not let irrigation water run from "
        "affected to healthy fields. " + NO_SPRAY_EN)),
    "potato-tuber-soft-rot": ("আলুর নরম পচা রোগ", "Potato Soft Rot", "Pectobacterium spp.", "bacterial", None, (
        STORE_BN + "ভেজা অবস্থায় আলু বস্তায় ভরবেন না; গুদামে বাতাস চলাচল রাখুন। পচা আলু সাথে সাথে সরিয়ে ফেলুন, কারণ পাশের আলুতেও ছড়ায়। "
        "জমিতে পানি জমতে দেবেন না। " + NO_SPRAY_BN,
        STORE_EN + "Never bag tubers wet; keep the store ventilated. Remove rotten tubers at once, since the rot spreads to "
        "neighbours. Avoid waterlogging in the field. " + NO_SPRAY_EN)),
    "potato-tuber-pink-rot": ("আলুর গোলাপি পচা রোগ", "Potato Pink Rot", "Phytophthora erythroseptica", "fungal", None, (
        TUBER_SEED_BN + "জমিতে পানি জমতে দেবেন না, নিকাশ ব্যবস্থা ভালো রাখুন। ভেজা মাটি থেকে আলু তুলে বাছাই করে আক্রান্ত আলু ফেলে দিন। "
        "শস্য পর্যায় মেনে চলুন। " + NO_SPRAY_BN,
        TUBER_SEED_EN + "Avoid waterlogging and keep drainage good. Sort tubers dug from wet soil and discard affected ones. "
        "Rotate crops. " + NO_SPRAY_EN)),
    "potato-tuber-bruising": ("আলুতে আঘাতের কালো দাগ (ব্ল্যাকস্পট ব্রুজিং)", "Potato Blackspot Bruising", "Mechanical injury (not a disease)",
                              "injury", None, (
        "এটি রোগ নয়, তোলা ও বহনের সময় আঘাতে আলুর ভেতরে কালো দাগ হয়। আলু ছুড়ে না ফেলে আস্তে নামান, বস্তা বেশি ভরবেন না, খুব ঠান্ডা অবস্থায় "
        "নাড়াচাড়া কম করুন। পটাশ সার ঠিক মাত্রায় দিলে আলু আঘাত সহ্য করতে পারে। কোনো ওষুধ লাগবে না।",
        "This is not a disease: dark patches form inside the tuber after knocks during digging and handling. Lower tubers gently "
        "instead of dropping them, do not overfill bags, and handle them less when very cold. Enough potash fertiliser makes "
        "tubers tougher. No medicine is needed.")),

    "tomato-fruit-healthy": ("সুস্থ টমেটো ফল", "Healthy tomato fruit", "", "healthy", None, None),
    "tomato-fruit-anthracnose": ("টমেটো ফলের এ্যানথ্রাকনোজ রোগ", "Tomato Fruit Anthracnose", "Colletotrichum spp.", "fungal", None, None),
    "tomato-fruit-blossom-end-rot": ("টমেটোর ফলের নিচে পচা (ব্লসম এন্ড রট)", "Tomato Blossom End Rot", "Calcium deficiency in the fruit",
                                     "nutrient", "tomato-blossom-end-rot", None),
    "tomato-fruit-cracking": ("টমেটো ফল ফাটা", "Tomato Fruit Cracking", "Uneven watering (not a disease)", "physiological", None, (
        "এটি রোগ নয়; মাটি অনেকদিন শুকনো থাকার পর হঠাৎ বেশি পানি (সেচ বা বৃষ্টি) পেলে ফল ফেটে যায়। নিয়মিত ও সমান হারে সেচ দিন, মাটিতে খড় বা "
        "কচুরিপানার মালচ দিন। ফল পুরো লাল হওয়ার আগে, রং ধরার শুরুতেই তুলুন। ফাটা ফল দ্রুত বিক্রি বা ব্যবহার করুন, কারণ ফাটল দিয়ে পচন ধরে। কোনো ওষুধ লাগবে না।",
        "This is not a disease: fruits split when dry soil suddenly gets a lot of water from irrigation or rain. Water regularly "
        "and evenly and mulch with straw or water hyacinth. Pick fruits as they start to colour. Use or sell cracked fruits soon, "
        "since rots enter through the cracks. No medicine is needed.")),
    "tomato-fruit-borer": ("টমেটোর ফল ছিদ্রকারী পোকা", "Tomato Fruit Borer", "Helicoverpa armigera", "insect", None, None),
    "tomato-fruit-late-blight": ("টমেটো ফলের নাবি ধসা (লেট ব্লাইট)", "Tomato Late Blight (fruit)", "Phytophthora infestans",
                                 "fungal", "tomato-late-blight", None),
    "tomato-fruit-mold": ("টমেটো ফলে ছাঁচ ও পচন", "Tomato Fruit Mould / Rot", "Fruit-rot fungi (e.g. Botrytis, Rhizopus)", "fungal", None, (
        "পচা ও ছাঁচ ধরা ফল সাথে সাথে তুলে জমি থেকে দূরে মাটিতে পুঁতে ফেলুন। ফল যেন মাটি না ছোঁয়, এজন্য গাছে খুঁটি দিন ও মালচ দিন। গাছের ওপর দিয়ে "
        "সেচ দেবেন না, বাতাস চলাচলের জন্য নিচের পাতা ছাঁটুন। তোলা ফল ঠান্ডা ও শুকনো জায়গায় রাখুন। ছাঁচের কারণ ছবি দেখে নিশ্চিত করা যায় না, "
        "তাই স্প্রের আগে উপসহকারী কৃষি কর্মকর্তাকে দেখান।",
        "Pick mouldy and rotten fruits at once and bury them away from the field. Stake plants and mulch so fruits do not touch "
        "the soil. Do not water over the plants; prune lower leaves for air flow. Keep picked fruits cool and dry. The exact "
        "mould cannot be confirmed from a photo, so show it to your local agriculture officer before spraying.")),
    "tomato-fruit-target-spot": ("টমেটো ফলের টার্গেট স্পট রোগ", "Tomato Target Spot (fruit)", "Corynespora cassiicola", "fungal", None, None),

    "rice-stem-healthy": ("সুস্থ ধানের কাণ্ড", "Healthy rice stem", "", "healthy", None, None),
    "rice-stem-rot": ("ধানের কাণ্ড পচা রোগ", "Rice Stem Rot", "Sclerotium oryzae (Magnaporthe salvinii)", "fungal", None, None),

    "brinjal-fruit-healthy": ("সুস্থ বেগুন", "Healthy brinjal fruit", "", "healthy", None, None),
    "brinjal-fruit-borer": ("বেগুনের ডগা ও ফল ছিদ্রকারী পোকা", "Brinjal Shoot and Fruit Borer", "Leucinodes orbonalis",
                            "insect", "brinjal-shoot-and-fruit-borer", None),
    "brinjal-fruit-phomopsis": ("বেগুনের ফোমোপসিস ফল পচা", "Brinjal Phomopsis Blight (fruit rot)", "Phomopsis vexans",
                                "fungal", "brinjal-phomopsis-blight", None),
    "brinjal-fruit-wet-rot": ("বেগুনের ফল ভেজা পচা", "Brinjal Fruit Wet Rot", "Fruit-rot fungi (e.g. Phytophthora, Choanephora)", "fungal", None, (
        "পচা ফল তুলে জমি থেকে দূরে মাটিতে পুঁতে ফেলুন। ফল যেন মাটি না ছোঁয়, নিচের পাতা ছেঁটে বাতাস চলাচল বাড়ান। জমিতে পানি জমতে দেবেন না, "
        "গাছের ওপর দিয়ে সেচ দেবেন না। বৃষ্টির মৌসুমে এ রোগ বেশি হয়। কোন ছত্রাক দায়ী তা ছবি দেখে নিশ্চিত করা যায় না, তাই স্প্রের আগে উপসহকারী "
        "কৃষি কর্মকর্তাকে দেখান।",
        "Pick rotten fruits and bury them away from the field. Keep fruits off the soil and prune lower leaves for air flow. "
        "Avoid waterlogging and overhead watering; the rot is worst in the rainy season. Which fungus is to blame cannot be "
        "confirmed from a photo, so show it to your local agriculture officer before spraying.")),
    "brinjal-fruit-cracking": ("বেগুন ফাটা", "Brinjal Fruit Cracking", "Uneven watering or nutrition (not a disease)", "physiological", None, (
        "এটি রোগ নয়; মাটির আর্দ্রতা হঠাৎ ওঠানামা করলে বা বোরনের অভাবে বেগুন ফাটে। নিয়মিত ও সমান হারে সেচ দিন, মালচ দিন, আর মাটি পরীক্ষা করে "
        "বোরন সার ঠিক মাত্রায় দিন। ফাটা বেগুন দ্রুত তুলে ফেলুন। কোনো ওষুধ লাগবে না।",
        "This is not a disease: brinjal fruits split when soil moisture swings or boron is short. Water regularly and evenly, "
        "mulch, and apply boron at the dose a soil test calls for. Pick cracked fruits early. No medicine is needed.")),

    "guava-fruit-healthy": ("সুস্থ পেয়ারা", "Healthy guava fruit", "", "healthy", None, None),
    "guava-fruit-anthracnose": ("পেয়ারার এ্যানথ্রাকনোজ রোগ", "Guava Anthracnose", "Colletotrichum gloeosporioides", "fungal", None, None),
    "guava-fruit-fly": ("পেয়ারার ফলের মাছি পোকা", "Guava Fruit Fly", "Bactrocera dorsalis", "insect", None, (
        "পোকা ধরা ও মাটিতে পড়া পেয়ারা প্রতিদিন কুড়িয়ে মাটিতে গভীর গর্তে পুঁতে ফেলুন। ফল মার্বেলের মতো ছোট থাকতেই কাগজ বা পলিথিন ব্যাগ দিয়ে "
        "ফল ঢেকে দিন। বাগানে মিথাইল ইউজেনল ফেরোমন ফাঁদ দিন (বিঘা প্রতি ৫-৬টি)। ফল তোলার কাছাকাছি সময়ে কীটনাশক স্প্রে করবেন না।",
        "Collect infested and fallen guavas every day and bury them deep. Bag fruits in paper or polythene while they are "
        "marble-sized. Hang methyl eugenol pheromone traps in the orchard (5-6 per bigha). Do not spray insecticide close to harvest.")),
}

# Active-ingredient choices (brand from an existing database entry) for classes DAE lists nothing for.
MEDICINES = {
    "tomato-fruit-anthracnose": [{"brand": "Amistar Top 325 SC", "from": "papaya-anthracnose"},
                                 {"brand": "Tilt 250 EC", "from": "papaya-anthracnose"}],
    "tomato-fruit-target-spot": [{"brand": "Amistar Top 325 SC", "from": "papaya-anthracnose"}],
    "rice-stem-rot": [{"brand": "Tilt 250 EC", "from": "rice-sheath-blight"}],
}
PART_OF = {"potato": "tuber", "tomato": "fruit", "rice": "stem", "brinjal": "fruit", "guava": "fruit"}


def main():
    present = {r["target"]: r["crop"] for r in csv.DictReader(open(SPLITS))}
    out = {}
    for cid, crop in sorted(present.items()):
        name_bn, name_en, pathogen, cause, db_id, care = CLASSES[cid]
        part = "stem" if cid == "potato-blackleg" else PART_OF[crop]
        out[cid] = {"crop": crop, "crop_bn": CROP[crop][0], "crop_en": CROP[crop][1], "part": part,
                    "part_bn": PART[part][0], "part_en": PART[part][1], "name_bn": name_bn, "name_en": name_en,
                    "pathogen": pathogen, "cause_type": cause, "db_id": db_id,
                    "medicines": [] if care else MEDICINES.get(cid, [])}
        if care:
            out[cid].update(care_only=True, care_bn=care[0], care_en=care[1])
    OUT.write_text(json.dumps({"note": "Classes of ONKUR's fruit, stem and tuber model. Built by "
                                       "tests/cv_eval/train/build_organ_classes.py.", "classes": out},
                              ensure_ascii=False, indent=1), encoding="utf-8")
    print(len(out), "classes;", sum(1 for v in out.values() if v.get("care_only")), "care only;",
          sum(1 for v in out.values() if v["db_id"]), "from the database")


if __name__ == "__main__":
    main()
