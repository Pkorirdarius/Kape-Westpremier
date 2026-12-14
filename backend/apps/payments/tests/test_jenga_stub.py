import pytest

from apps.payments.jenga import JengaConfig, JengaPaymentClient


@pytest.mark.parametrize("enabled", [False, True])
def test_jenga_stub_never_claims_to_verify_payment(enabled):
    client = JengaPaymentClient(
        JengaConfig(
            enabled=enabled,
            merchant_code="merchant",
            api_key="key",
        )
    )

    assert client.is_enabled() is enabled
    with pytest.raises(NotImplementedError, match="not enabled"):
        client.verify_payment(reference="booking-reference")
