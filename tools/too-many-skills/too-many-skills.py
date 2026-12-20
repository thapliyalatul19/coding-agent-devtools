"""Run too-many-skills from a clone or a plugin folder without installing anything: python too-many-skills.py <command>."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from too_many_skills.cli import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
