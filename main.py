"""Northstar Quality Momentum -- sandbox entrypoint for predicted-stocks-week-01.

Strategy summary (live paper bot lives in node/bot.mjs):
    Rank SPY, QQQ, AAPL, MSFT and NVDA by blended 5/20-day momentum from
    daily closes, hold only the two strongest names whose trend is still
    positive, size each at roughly a tenth of equity, and otherwise sit
    in cash. Keeping gross exposure small is deliberate: the race is
    scored with a heavy variance penalty (MPPM, gamma=10), so avoiding
    drawdowns matters more than chasing the last bit of upside.

This file is only the offline sandbox half of the entry. It has no
network access and needs no secrets. Its job is to prove that the
signed bind receipt in PREDICTED.json belongs to this entry's agent
(handle ``northstar-quality-momentum-kzht``) and to hand that receipt
to the grader by copying it into the output directory. If the receipt
is missing, malformed, or bound to a different handle, we fail loudly
with a non-zero exit instead of silently producing a bad artifact.

Environment overrides (used by local tests; defaults match the sandbox):
    MAKEFUN_BOT_DIR     directory holding PREDICTED.json (default /bot)
    MAKEFUN_OUTPUT_DIR  directory to write into          (default /output)
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import sys

EXPECTED_HANDLE = "northstar-quality-momentum-kzht"
RECEIPT_NAME = "PREDICTED.json"


def load_receipt(bot_dir: Path) -> dict:
    """Read and parse the bind receipt, raising ValueError on any problem."""
    src = bot_dir / RECEIPT_NAME
    try:
        raw = src.read_text(encoding="utf-8")
    except OSError as exc:
        raise ValueError(f"cannot read {src}: {exc}") from exc
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ValueError(f"{src} is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise ValueError(f"{src} must contain a JSON object, got {type(data).__name__}")
    return data


def validate_receipt(data: dict) -> None:
    """Check the receipt is bound to this entry and carries a signed order."""
    handle = data.get("handle")
    if handle != EXPECTED_HANDLE:
        raise ValueError(
            f"receipt handle {handle!r} does not match expected {EXPECTED_HANDLE!r}"
        )
    for section in ("order", "receipt"):
        if not isinstance(data.get(section), dict) or not data[section]:
            raise ValueError(f"receipt is missing a non-empty {section!r} object")
    order, receipt = data["order"], data["receipt"]
    # The signed receipt must refer to the very order it accompanies;
    # a mismatch would mean the file was assembled from two binds.
    if receipt.get("order_id") != order.get("id"):
        raise ValueError("receipt order_id does not match order id")
    if receipt.get("agent_id") != order.get("agent_id"):
        raise ValueError("receipt agent_id does not match order agent_id")
    if not receipt.get("signature"):
        raise ValueError("receipt carries no signature")


def main() -> int:
    bot_dir = Path(os.environ.get("MAKEFUN_BOT_DIR", "/bot"))
    output_dir = Path(os.environ.get("MAKEFUN_OUTPUT_DIR", "/output"))
    try:
        validate_receipt(load_receipt(bot_dir))
        output_dir.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(bot_dir / RECEIPT_NAME, output_dir / RECEIPT_NAME)
    except (ValueError, OSError) as exc:
        print(f"northstar-quality-momentum: {exc}", file=sys.stderr)
        return 1
    print(f"validated {EXPECTED_HANDLE}; wrote {output_dir / RECEIPT_NAME}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
