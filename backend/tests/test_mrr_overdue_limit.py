"""O MRR só conta contas em dia ou com no máximo 15 dias de atraso."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace

from app.services.revenue import mrr_breakdown

NOW = datetime(2026, 12, 10, 12, 0, tzinfo=timezone.utc)


def _sub(status="active", days_late=0, mrr="100", valid_until="auto"):
    if valid_until == "auto":
        valid_until = NOW - timedelta(days=days_late)
    return SimpleNamespace(
        status=status, mrr_amount=Decimal(mrr), valid_until=valid_until, failed_attempts=0,
        plan="professional", billing_cycle="monthly", payment_method_type="card",
    )


def test_conta_em_dia_e_ate_15_dias_contam():
    result = mrr_breakdown([_sub(), _sub("past_due", 1), _sub("past_due", 15)], NOW)
    assert result.mrr == Decimal("300") and result.customers == 3


def test_mais_de_15_dias_fica_fora():
    result = mrr_breakdown([_sub("past_due", 16), _sub("active", 40), _sub()], NOW)
    assert result.mrr == Decimal("100") and result.customers == 1


def test_sem_validade_conta():
    assert mrr_breakdown([_sub(valid_until=None)], NOW).mrr == Decimal("100")
