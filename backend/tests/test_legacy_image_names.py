"""Fotos antigas com extensão em maiúsculas (.JPG) também ganham versão leve."""
from app.api.v1.endpoints.public_images import _LEGACY_NAME
from app.services.public_page_renderer import _legacy_srcset

ID = "33d6fd7c-17c5-43b4-9754-a840e1226412"


def test_proxy_aceita_extensao_maiuscula():
    for ext in ("jpg", "JPG", "jpeg", "JPEG", "png", "PNG"):
        assert _LEGACY_NAME.match(f"{ID}.{ext}")
    assert not _LEGACY_NAME.match(f"{ID}.gif")


def test_srcset_gerado_para_extensao_maiuscula():
    url = f"https://conta.blob.core.windows.net/media/{ID}.JPG"
    assert "/api/v1/public/img?u=" in _legacy_srcset(url)
    assert _legacy_srcset(f"https://conta.blob.core.windows.net/media/{ID}.gif") == ""
