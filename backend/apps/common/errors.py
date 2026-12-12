from __future__ import annotations


class PublicError(ValueError):
    """A validation error with a curated, staff-facing message.

    Messages raised through this type are written for the UI and never include
    tracebacks or internal details. Exposing them via a dedicated attribute
    (instead of ``str(exc)``) makes that contract explicit and avoids leaking
    arbitrary exception text to clients.
    """

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.public_message = message
