"""Guest-facing policy text derived from editable hotel settings.

The cancellation cutoff is stored in ``HotelSetting`` and can be changed in
Django admin.  Every surface (booking sidebar, confirmation, policy page) must
therefore build its wording from this module instead of hard-coding "24 hours".
"""

from __future__ import annotations


def _hours_phrase(hours: int, language: str) -> str:
    if language == "sw":
        return f"saa {hours}"
    return f"{hours} hour" if hours == 1 else f"{hours} hours"


def cancellation_policy(cutoff_hours: int, language: str = "en") -> dict:
    """Return the summary and full cancellation policy for a cutoff.

    ``cutoff_hours`` is the number of hours before check-in at which free
    cancellation ends.  The reference point (before check-in versus after
    booking) is still awaiting hotel confirmation; see ``docs/DECISIONS.md``.
    """

    hours = max(0, int(cutoff_hours or 0))

    if language == "sw":
        phrase = _hours_phrase(hours, "sw")
        summary = (
            f"Kughairi bila malipo hadi {phrase} kabla ya kuingia. "
            f"Ndani ya {phrase} ukiwajulisha: 50% hurejeshwa. "
            "Usipofika: hakuna kurejeshewa."
        )
        body = (
            f"Ghairi zaidi ya {phrase} kabla ya kuingia: kughairi bila malipo "
            "na kurejeshewa kiasi chote ulicholipa.\n\n"
            f"Ghairi ndani ya {phrase} kabla ya kuingia na uwajulishe "
            "mapokezi: 50% ya jumla ya kiasi ulicholipwa hurejeshwa.\n\n"
            "Usipofika (no-show): hakuna kurejeshewa pesa. Hii inatumika hata "
            "ukiwa umetujulisha kuwa hutafika.\n\n"
            "Mapokezi hushughulikia kurejesha pesa kwa njia ya malipo "
            "uliyotumia ulipoweka nafasi. Wasiliana nasi ikiwa unataka "
            "kubadilisha tarehe badala ya kughairi."
        )
        return {
            "cutoff_hours": hours,
            "summary": summary,
            "body": body,
        }

    phrase = _hours_phrase(hours, "en")
    summary = (
        f"Free cancellation until {phrase} before check-in. "
        f"Within {phrase} with notice: 50% refund. "
        "No-show: no refund."
    )
    body = (
        f"Cancel more than {phrase} before check-in: free cancellation and a "
        "full refund of the amount paid.\n\n"
        f"Cancel within {phrase} before check-in and tell the front desk: 50% "
        "of the total amount paid is refunded.\n\n"
        "No-show: if you do not arrive, there is no refund. This also applies "
        "when you have told us that you will not arrive.\n\n"
        "Refunds are handled by the front desk using the payment method from "
        "your booking. Contact us if you need to change dates instead of "
        "cancelling."
    )
    return {
        "cutoff_hours": hours,
        "summary": summary,
        "body": body,
    }


def cancellation_policy_payload(cutoff_hours: int) -> dict:
    """Serialise the policy in both guest languages for API consumers."""

    return {
        "cutoff_hours": max(0, int(cutoff_hours or 0)),
        "summary_en": cancellation_policy(cutoff_hours, "en")["summary"],
        "summary_sw": cancellation_policy(cutoff_hours, "sw")["summary"],
    }
