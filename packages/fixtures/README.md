# @document-vault/fixtures

Generated fake documents for tests. Real documents, even blurred or cropped, never enter this repository.

The fixtures use placeholder names that sample forms use in each language (Max Mustermann, Jean Dupont, John Doe, فلان الفلاني) and made-up numbers.

Tests make the files they need in memory:

- `fakePdf(pages)` writes a small PDF with a real text layer, one page per entry, each a few lines of text.
- `fakePng({ width, height, color })` writes a plain PNG, standing in for a scan or a photo.

Planned, as part of the search work: scans whose text exists only as pixels, in English, French, German and Arabic, to test text recognition.
