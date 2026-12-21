"""Compatibility import for experiments run directly from the command line."""
from pathlib import Path
import sys

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.matching_rules import check

__all__ = ["check"]
