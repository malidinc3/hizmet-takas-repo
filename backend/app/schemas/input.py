import re
from typing import Annotated

from pydantic import AfterValidator

_UNSUPPORTED = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ud800-\udfff]")


def validate_text(value: str) -> str:
    if _UNSUPPORTED.search(value):
        raise ValueError("Unsupported control character or invalid Unicode")
    return value


ValidateText = AfterValidator(validate_text)
UserText = Annotated[str, ValidateText]
