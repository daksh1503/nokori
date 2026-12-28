# Fonts

The files in `public/fonts` are finished; you only need this when the app shows new Japanese characters (a unit test tells you) or a pixel letter must change.

1. `python3 -m venv /tmp/fonts && /tmp/fonts/bin/pip install fonttools brotli`
2. Japanese: download "Zen Kaku Gothic New" Bold (OFL) from Google Fonts, then `/tmp/fonts/bin/python japanese.py ZenKakuGothicNew-Bold.ttf`.
3. Pixel faces: download "DotGothic16" (OFL), then `/tmp/fonts/bin/python town.py DotGothic16-Regular.ttf`. Town 8 is drawn in `town8.json`.

Familjen Grotesk is used as published (variable, weights 400 to 700) in three parts: Latin, Latin extended and Vietnamese. Licences are beside the fonts.
