# Venice Image Hub — Modular Build

This package separates the uploaded Image Hub source into an HTML entry point, one stylesheet, and ordered JavaScript files.

## Upload
Upload the contents of this ZIP into the same GitHub Pages folder that currently contains the Image Hub `index.html`. Keep the `css/` and `js/` folders in place.

## Removed
- Smart Mask tab and view
- Retouch Studio tab and view
- Smart Mask module script
- Retouch-only JavaScript functions

## Preserved
The remaining source sections are carried over in their original execution order. The JavaScript files are classic scripts (not ES modules), preserving the existing inline `onclick` handlers and shared global functions.

## Important
This is a first modular extraction from the DOCX source supplied in this chat. Test the deployed copy before replacing or deleting your existing working version. Keep a backup of the current GitHub files.
