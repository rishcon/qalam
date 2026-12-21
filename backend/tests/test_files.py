import io
import zipfile

from tests.conftest import CLIENT_HEADERS, png_bytes


async def upload(client, name: str, data: bytes, ctype: str = "application/octet-stream"):
    return await client.post(
        "/api/files", files={"file": (name, data, ctype)}, data={"book_id": "book-1"}, headers=CLIENT_HEADERS
    )


async def test_upload_and_download_image(authed):
    data = png_bytes((10, 7))
    res = await upload(authed, "cover.png", data, "image/png")
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["kind"] == "image"
    assert body["mime"] == "image/png"
    assert (body["width"], body["height"]) == (10, 7)

    got = await authed.get(body["url"])
    assert got.status_code == 200
    assert got.content == data
    assert got.headers["x-content-type-options"] == "nosniff"
    assert got.headers["content-type"] == "image/png"


async def test_declared_type_is_ignored(authed):
    # Claims to be an image but is HTML.
    res = await upload(authed, "x.png", b"<html><script>alert(1)</script></html>", "image/png")
    assert res.status_code == 415


async def test_svg_is_rejected(authed):
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    assert (await upload(authed, "a.svg", svg, "image/svg+xml")).status_code == 415


async def test_corrupted_image_is_rejected(authed):
    broken = png_bytes()[:30]
    assert (await upload(authed, "broken.png", broken)).status_code == 415


async def test_size_limit(authed, settings):
    settings.max_image_bytes = 100
    assert (await upload(authed, "big.png", png_bytes((200, 200)))).status_code == 413


async def test_plain_text_and_docx_are_accepted(authed):
    txt = await upload(authed, "note.txt", "Заметка о маяке".encode())
    assert txt.status_code == 201 and txt.json()["mime"] == "text/plain"

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("[Content_Types].xml", "<Types/>")
        zf.writestr("word/document.xml", "<w:document/>")
    docx = await upload(authed, "draft.docx", buf.getvalue())
    assert docx.status_code == 201
    assert docx.json()["mime"].endswith("wordprocessingml.document")


async def test_random_zip_is_rejected(authed):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("evil.exe", "MZ")
    assert (await upload(authed, "x.zip", buf.getvalue())).status_code == 415


async def test_upload_requires_auth(client):
    assert (await upload(client, "a.png", png_bytes())).status_code == 401


async def test_identical_files_are_deduplicated(authed, settings):
    data = png_bytes((3, 3))
    a = (await upload(authed, "a.png", data)).json()
    b = (await upload(authed, "b.png", data)).json()
    assert a["id"] != b["id"]
    stored = [p for p in settings.upload_dir.rglob("*") if p.is_file() and ".tmp" not in p.parts]
    assert len(stored) == 1
