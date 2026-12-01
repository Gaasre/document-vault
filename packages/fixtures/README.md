# @document-vault/fixtures

Generated fake documents for tests. Real documents, even blurred or cropped, never enter this repository.

The fixtures use placeholder names that sample forms use in each language (Max Mustermann, Jean Dupont, John Doe, فلان الفلاني) and made-up numbers.

Tests make the files they need in memory:

- `fakePdf(pages)` writes a small PDF with a real text layer, one page per entry, each a few lines of text.
- `fakePng({ width, height, color })` writes a plain PNG, standing in for a scan or a photo.

Scans whose words exist only as pixels are drawn where a renderer is at hand: the end-to-end test draws one in the browser, and the server's text recognition test draws a `fakePdf` page with poppler.
