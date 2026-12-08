# Form Field Type

An InDesign panel that sets the font and font size used by new Buttons and Forms text fields.

InDesign always creates those fields in its built-in font (Minion Pro Regular, 12 pt) and does not offer a preference for it. This extension watches for a new text field and applies your font once. After that, the Buttons and Forms panel stays in charge of that field.

## What sticks and what does not

- Turn on **Apply this font to new text fields**. A text field created after that gets the font and size from the panel.
- Change that field later in **Window > Interactive > Buttons and Forms**. The extension sees the new font and does not change the field again.
- Changing the panel settings updates only fields that are still using the default. A field you restyled is left alone.
- Text fields already in a document when InDesign opened it are left alone. **Apply default to untouched fields** updates the ones that still have InDesign’s built-in font. **Apply default to selected fields** sets the fields you select, including ones you previously restyled.
- Duplicating a field keeps the copy’s font.

## Install

The extension is unsigned, so InDesign will load it only with PlayerDebugMode on.

macOS:

```bash
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
defaults write com.adobe.CSXS.12 PlayerDebugMode 1
```

CEP 11 is InDesign 2023–2024. CEP 12 is InDesign 2025–2027.

Copy or symlink the folder into the CEP extensions directory:

```bash
ln -sfn "/Users/deanenettles/Documents/GitHub/Deane-New-Site_2/indesign-form-field-defaults" \
  "$HOME/Library/Application Support/Adobe/CEP/extensions/com.deane.formfielddefaults"
```

Restart InDesign, then open **Window > Extensions > Form Field Type**.

On first launch the panel installs a startup script for each InDesign version on this Mac, under:

`~/Library/Preferences/Adobe InDesign/Version XX.0/en_US/Scripts/Startup Scripts/FormFieldDefaults.jsx`

That script keeps the default active after you close the panel, until you quit InDesign. Quit and reopen InDesign once after installing so the startup script is picked up.

Preferences are stored in `~/Library/Application Support/FormFieldDefaults/prefs.json`.

## If a brand-new field does not change

Create a text field and do not edit its font. If it shows something other than Minion Pro Regular 12 pt, select it, open **If brand-new fields keep the wrong font**, and click **Learn built-in default from selection**. New fields that still have that font will then receive your default.

## Requirements

- Adobe InDesign 2020 or later (tested against the 2023–2027 installs on this Mac)
- CEP 9 or later
