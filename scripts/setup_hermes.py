#!/usr/bin/env python3
"""Configure hermes-agent for MindBase Enterprise."""
import subprocess
import sys
import pathlib
from mindbase.hermes.config import write_hermes_config


def main():
    print("Writing hermes config...")
    path = write_hermes_config()
    print(f"  Config written to: {path}")

    vendor = pathlib.Path(__file__).parent.parent / "vendor" / "hermes-agent"
    print("Installing hermes dependencies...")
    subprocess.run([sys.executable, "-m", "pip", "install", "-e", str(vendor) + "[all]"],
                   check=True)
    print("Done. Run: hermes gateway --platform api_server")


if __name__ == "__main__":
    main()
