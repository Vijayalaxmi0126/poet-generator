# app.py
from flask import Flask, render_template, request, jsonify
import random
import html

app = Flask(__name__)

# --- Emotion-based poem templates ---
EMOTION_TEMPLATES = {
    "happy": [
        "Sunlight fills the sky of {topic},\nEvery line a cheerful sigh.",
        "Bright and warm, {topic} gleams,\nA golden river in my dreams."
    ],
    "sad": [
        "Rain on the glass of {topic}'s name,\nSoft tears whisper through the frame.",
        "In quiet sighs, {topic} fades,\nA tender ache the heart still trades."
    ],
    "angry": [
        "Flames curl around {topic}'s cry,\nThunder answers from the sky.",
        "The storm of {topic} breaks the air,\nEvery word a spark of flare."
    ],
    "surprised": [
        "A sudden laugh, {topic} blooms anew,\nLike morning light that cuts right through.",
        "{topic} gasps in colors bright,\nA spark of wonder, pure delight!"
    ],
    "fear": [
        "In trembling air, {topic} hides,\nShadows dance where courage bides.",
        "{topic} whispers low and deep,\nAs moonlight guards what fears must keep."
    ],
    "neutral": [
        "{topic} rests on even ground,\nCalm and steady, without a sound.",
        "Through gentle eyes, {topic} flows,\nA quiet truth that softly glows."
    ]
}

# Map detected emotions to our defined ones
EMOTION_MAP = {
    "neutral": "neutral",
    "happy": "happy",
    "sad": "sad",
    "angry": "angry",
    "fearful": "fear",
    "disgusted": "angry",  # treat disgust as anger
    "surprised": "surprised"
}

# --- Function to generate poem ---
def generate_poem(topic: str, emotion_label: str) -> str:
    topic = html.escape(topic.strip() or "this moment")
    mapped = EMOTION_MAP.get(emotion_label.lower(), "neutral")
    templates = EMOTION_TEMPLATES.get(mapped, EMOTION_TEMPLATES["neutral"])
    poem_template = random.choice(templates)
    poem = poem_template.format(topic=topic)
    ending = random.choice([
        "\n\n— written softly in the air",
        "\n\n— a fleeting spark of thought",
        "\n\n— where feeling meets rhyme"
    ])
    return poem + ending

# --- Flask routes ---
@app.route("/")
def index():
    return render_template("index.html")

@app.route("/generate", methods=["POST"])
def generate():
    try:
        data = request.get_json(force=True)
        topic = data.get("topic", "")
        emotion = data.get("emotion", "neutral")
        poem = generate_poem(topic, emotion)
        return jsonify({"poem": poem, "emotion_used": emotion})
    except Exception as e:
        print("Error generating poem:", e)
        return jsonify({"error": str(e)}), 500

# --- Run the Flask app ---
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
