"""Download and verify the same model used by the local matching tests."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

MODEL = "https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900"
FILES = {
    "tokenizer.json": "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441",
    "onnx/model_quantized.onnx": "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc",
}


def prepare(directory: Path) -> None:
    directory.mkdir(exist_ok=True)
    for filename, expected in FILES.items():
        target = directory / Path(filename).name
        if target.exists() and sha256(target.read_bytes()).hexdigest() == expected:
            continue
        digest = sha256()
        temporary = target.with_suffix(".part")
        with urlopen(f"{MODEL}/{filename}", timeout=60) as response, temporary.open("wb") as output:
            while chunk := response.read(1024 * 1024):
                digest.update(chunk)
                output.write(chunk)
        if digest.hexdigest() != expected:
            raise ValueError(f"Model file mismatch: {filename}")
        temporary.replace(target)


if __name__ == "__main__":
    prepare(Path(__file__).resolve().parent / "matching-model")
