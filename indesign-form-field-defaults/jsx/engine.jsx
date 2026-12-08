#targetengine "FormFieldDefaults"

/*
 * Form Field Type
 * Default font and size for Buttons and Forms text fields.
 *
 * A new text field still wearing InDesign's built-in font is set once.
 * After that, the field is remembered. If its font later differs from the
 * font this extension applied, Buttons and Forms (or any other edit) wins
 * and the field is never rewritten.
 * Fields already in a document when it is first seen are left alone.
 */

var FFD_TASK_NAME = "FormFieldDefaultsWatch";

/*
 * InDesign 2027's ExtendScript has no JSON object. The panel, the font list,
 * and Learn all come back through JSON, so provide it when the host does not.
 */
function ffdJsonEscape(text) {
    var out = "";
    var source = String(text);
    var index;
    for (index = 0; index < source.length; index++) {
        var ch = source.charAt(index);
        var code = source.charCodeAt(index);
        if (ch === "\\") {
            out += "\\\\";
        } else if (ch === '"') {
            out += '\\"';
        } else if (ch === "\n") {
            out += "\\n";
        } else if (ch === "\r") {
            out += "\\r";
        } else if (ch === "\t") {
            out += "\\t";
        } else if (code < 32 || code > 126) {
            var hex = code.toString(16);
            while (hex.length < 4) {
                hex = "0" + hex;
            }
            out += "\\u" + hex;
        } else {
            out += ch;
        }
    }
    return out;
}

function ffdJsonStringify(value) {
    var kind = typeof value;
    if (value === null || kind === "undefined") {
        return "null";
    }
    if (kind === "number") {
        return isFinite(value) ? String(value) : "null";
    }
    if (kind === "boolean") {
        return value ? "true" : "false";
    }
    if (kind === "string") {
        return '"' + ffdJsonEscape(value) + '"';
    }
    if (kind !== "object") {
        return "null";
    }
    var index;
    if (value instanceof Array) {
        var items = [];
        for (index = 0; index < value.length; index++) {
            items.push(ffdJsonStringify(value[index]));
        }
        return "[" + items.join(",") + "]";
    }
    var parts = [];
    var key;
    for (key in value) {
        if (value.hasOwnProperty(key) && typeof value[key] !== "undefined" && typeof value[key] !== "function") {
            parts.push('"' + ffdJsonEscape(key) + '":' + ffdJsonStringify(value[key]));
        }
    }
    return "{" + parts.join(",") + "}";
}

function ffdJsonParse(text) {
    var source = String(text);
    var at = 0;

    function fail(message) {
        throw new Error(message);
    }

    function skip() {
        while (at < source.length) {
            var ch = source.charAt(at);
            if (ch !== " " && ch !== "\n" && ch !== "\r" && ch !== "\t") {
                break;
            }
            at++;
        }
    }

    function hexValue(ch) {
        var code = ch.charCodeAt(0);
        if (code >= 48 && code <= 57) {
            return code - 48;
        }
        if (code >= 97 && code <= 102) {
            return code - 87;
        }
        if (code >= 65 && code <= 70) {
            return code - 55;
        }
        fail("Bad JSON escape");
    }

    function parseString() {
        if (source.charAt(at) !== '"') {
            fail("JSON expected a string");
        }
        at++;
        var out = "";
        while (at < source.length) {
            var ch = source.charAt(at);
            if (ch === '"') {
                at++;
                return out;
            }
            if (ch === "\\") {
                at++;
                var esc = source.charAt(at);
                if (esc === '"' || esc === "\\" || esc === "/") {
                    out += esc;
                } else if (esc === "b") {
                    out += "\b";
                } else if (esc === "f") {
                    out += "\f";
                } else if (esc === "n") {
                    out += "\n";
                } else if (esc === "r") {
                    out += "\r";
                } else if (esc === "t") {
                    out += "\t";
                } else if (esc === "u") {
                    var hex = 0;
                    var h;
                    for (h = 0; h < 4; h++) {
                        at++;
                        hex = hex * 16 + hexValue(source.charAt(at));
                    }
                    out += String.fromCharCode(hex);
                } else {
                    fail("Bad JSON escape");
                }
            } else {
                out += ch;
            }
            at++;
        }
        fail("JSON string was not closed");
    }

    function parseNumber() {
        var start = at;
        if (source.charAt(at) === "-") {
            at++;
        }
        while (at < source.length && source.charAt(at) >= "0" && source.charAt(at) <= "9") {
            at++;
        }
        if (source.charAt(at) === ".") {
            at++;
            while (at < source.length && source.charAt(at) >= "0" && source.charAt(at) <= "9") {
                at++;
            }
        }
        if (at === start || source.charAt(start) === "-" && at === start + 1) {
            fail("JSON expected a value");
        }
        return Number(source.substring(start, at));
    }

    function parseValue() {
        skip();
        var ch = source.charAt(at);
        if (ch === "{") {
            return parseObject();
        }
        if (ch === "[") {
            return parseArray();
        }
        if (ch === '"') {
            return parseString();
        }
        if (source.substr(at, 4) === "true") {
            at += 4;
            return true;
        }
        if (source.substr(at, 5) === "false") {
            at += 5;
            return false;
        }
        if (source.substr(at, 4) === "null") {
            at += 4;
            return null;
        }
        return parseNumber();
    }

    function parseObject() {
        var obj = {};
        at++;
        skip();
        if (source.charAt(at) === "}") {
            at++;
            return obj;
        }
        while (at < source.length) {
            skip();
            var key = parseString();
            skip();
            if (source.charAt(at) !== ":") {
                fail("JSON expected :");
            }
            at++;
            obj[key] = parseValue();
            skip();
            if (source.charAt(at) === "}") {
                at++;
                return obj;
            }
            if (source.charAt(at) !== ",") {
                fail("JSON expected ,");
            }
            at++;
        }
        fail("JSON object was not closed");
    }

    function parseArray() {
        var list = [];
        at++;
        skip();
        if (source.charAt(at) === "]") {
            at++;
            return list;
        }
        while (at < source.length) {
            list.push(parseValue());
            skip();
            if (source.charAt(at) === "]") {
                at++;
                return list;
            }
            if (source.charAt(at) !== ",") {
                fail("JSON expected ,");
            }
            at++;
        }
        fail("JSON array was not closed");
    }

    if (!source) {
        fail("Empty JSON");
    }
    var value = parseValue();
    skip();
    if (at !== source.length) {
        fail("Unexpected JSON");
    }
    return value;
}

if (typeof JSON === "undefined") {
    JSON = {};
}
if (typeof JSON.stringify !== "function") {
    JSON.stringify = ffdJsonStringify;
}
if (typeof JSON.parse !== "function") {
    JSON.parse = ffdJsonParse;
}

function ffdDefaults() {
    return {
        enabled: false,
        fontFamily: "Helvetica",
        fontStyle: "Regular",
        fontSize: 10,
        sizeMode: "fixed",
        factoryFamily: "Minion Pro",
        factoryStyle: "Regular",
        factorySize: 12
    };
}

function ffdResult(obj) {
    try {
        return JSON.stringify(obj);
    } catch (e) {
        var detail = "Could not encode a response";
        try {
            detail += ": " + (e.message || e);
        } catch (ignore) {}
        return '{"success":false,"message":"' + ffdJsonEscape(detail) + '"}';
    }
}

function ffdPrefsFolder() {
    var folder = Folder(Folder.userData.fsName + "/FormFieldDefaults");
    if (!folder.exists) {
        folder.create();
    }
    return folder;
}

function ffdPrefsFile() {
    return File(ffdPrefsFolder().fsName + "/prefs.json");
}

function ffdLogError(message) {
    try {
        var file = File(ffdPrefsFolder().fsName + "/startup-error.txt");
        file.encoding = "UTF-8";
        file.open("w");
        file.write(String(message));
        file.close();
    } catch (e) {}
}

function ffdNormalize(raw) {
    var defaults = ffdDefaults();
    var prefs = {};
    var key;
    for (key in defaults) {
        if (defaults.hasOwnProperty(key)) {
            prefs[key] = defaults[key];
        }
    }
    if (!raw) {
        return prefs;
    }
    if (raw.enabled === true || raw.enabled === "true") {
        prefs.enabled = true;
    } else if (raw.enabled === false || raw.enabled === "false") {
        prefs.enabled = false;
    }
    if (raw.fontFamily) {
        prefs.fontFamily = String(raw.fontFamily);
    }
    if (raw.fontStyle) {
        prefs.fontStyle = String(raw.fontStyle);
    }
    if (raw.factoryFamily) {
        prefs.factoryFamily = String(raw.factoryFamily);
    }
    if (raw.factoryStyle) {
        prefs.factoryStyle = String(raw.factoryStyle);
    }
    var size = Number(raw.fontSize);
    if (!isNaN(size) && size >= 1 && size <= 1296) {
        prefs.fontSize = Math.round(size * 100) / 100;
    }
    var factorySize = Number(raw.factorySize);
    if (!isNaN(factorySize) && factorySize >= 0 && factorySize <= 1296) {
        prefs.factorySize = Math.round(factorySize * 100) / 100;
    }
    prefs.sizeMode = raw.sizeMode === "auto" ? "auto" : "fixed";
    return prefs;
}

function ffdLoadPrefs() {
    var file = ffdPrefsFile();
    if (!file.exists) {
        return ffdDefaults();
    }
    var text = "";
    try {
        file.encoding = "UTF-8";
        if (!file.open("r")) {
            return ffdDefaults();
        }
        text = file.read();
        file.close();
        return ffdNormalize(JSON.parse(text));
    } catch (e) {
        try {
            file.close();
        } catch (ignore) {}
        return ffdDefaults();
    }
}

function ffdWritePrefs(prefs) {
    var file = ffdPrefsFile();
    var body = JSON.stringify(ffdNormalize(prefs));
    file.encoding = "UTF-8";
    file.lineFeed = "Unix";
    if (!file.open("w")) {
        throw new Error("Could not save preferences.");
    }
    file.write(body);
    file.close();
}

function ffdReadPrefs() {
    if (!$.global.ffdPrefs) {
        $.global.ffdPrefs = ffdLoadPrefs();
    }
    return $.global.ffdPrefs;
}

function ffdQuote(value) {
    return '"' + String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function ffdEnginePath() {
    try {
        if ($.fileName) {
            return File($.fileName).fsName;
        }
    } catch (e) {}
    return $.global.ffdEnginePath || "";
}

function ffdInstallStartup() {
    var enginePath = ffdEnginePath();
    if (!enginePath) {
        return 0;
    }
    $.global.ffdEnginePath = enginePath;
    var body = '#targetengine "FormFieldDefaults"\n' +
        'try {\n' +
        '    var __ffdEngine = File(' + ffdQuote(enginePath) + ');\n' +
        '    if (__ffdEngine.exists) {\n' +
        '        $.evalFile(__ffdEngine);\n' +
        '    }\n' +
        '} catch (e) {\n' +
        '    try {\n' +
        '        var __ffdLogFolder = Folder(Folder.userData.fsName + "/FormFieldDefaults");\n' +
        '        if (!__ffdLogFolder.exists) { __ffdLogFolder.create(); }\n' +
        '        var __ffdLog = File(__ffdLogFolder.fsName + "/startup-error.txt");\n' +
        '        __ffdLog.encoding = "UTF-8";\n' +
        '        if (__ffdLog.open("w")) { __ffdLog.write(String(e)); __ffdLog.close(); }\n' +
        '    } catch (e2) {}\n' +
        '}\n';

    var root = Folder(Folder.appData.fsName + "/Adobe/InDesign");
    if (!root.exists) {
        return 0;
    }
    var versions = root.getFiles(function (entry) {
        return entry instanceof Folder && /^Version /.test(entry.name);
    });
    var installed = 0;
    var i;
    for (i = 0; i < versions.length; i++) {
        var locales = versions[i].getFiles(function (entry) {
            return entry instanceof Folder;
        });
        var j;
        for (j = 0; j < locales.length; j++) {
            var scripts = Folder(locales[j].fsName + "/Scripts");
            if (!scripts.exists) {
                continue;
            }
            var startup = Folder(scripts.fsName + "/Startup Scripts");
            if (!startup.exists && !startup.create()) {
                continue;
            }
            var file = File(startup.fsName + "/FormFieldDefaults.jsx");
            file.encoding = "UTF-8";
            file.lineFeed = "Unix";
            if (file.open("w")) {
                file.write(body);
                file.close();
                installed++;
            }
        }
    }
    return installed;
}

function ffdRound(value) {
    return Math.round(Number(value) * 100) / 100;
}

function ffdFamilyName(applied) {
    if (applied === null || applied === undefined) {
        return "";
    }
    if (typeof applied === "string") {
        var tab = applied.indexOf("\t");
        return tab === -1 ? applied : applied.substring(0, tab);
    }
    try {
        if (applied.fontFamily) {
            return String(applied.fontFamily);
        }
        if (applied.name) {
            var name = String(applied.name);
            var split = name.indexOf("\t");
            return split === -1 ? name : name.substring(0, split);
        }
    } catch (e) {}
    return String(applied);
}

function ffdReadBox(box) {
    return {
        family: ffdFamilyName(box.appliedFont),
        style: String(box.fontStyle || ""),
        size: ffdRound(box.fontSize)
    };
}

function ffdSignature(info) {
    return String(info.family) + "\n" + String(info.style) + "\n" + ffdRound(info.size);
}

function ffdDesiredSize(prefs) {
    return prefs.sizeMode === "auto" ? 0 : ffdRound(prefs.fontSize);
}

function ffdPrefSig(prefs) {
    return prefs.fontFamily + "\n" + prefs.fontStyle + "\n" + String(ffdDesiredSize(prefs));
}

function ffdSame(info, prefs) {
    return info.family === prefs.fontFamily &&
        info.style === prefs.fontStyle &&
        Math.abs(info.size - ffdDesiredSize(prefs)) < 0.01;
}

function ffdIsFactory(info, prefs) {
    return info.family === prefs.factoryFamily &&
        info.style === prefs.factoryStyle &&
        Math.abs(info.size - ffdRound(prefs.factorySize)) < 0.01;
}

function ffdFontAvailable(prefs) {
    var key = prefs.fontFamily + "\n" + prefs.fontStyle;
    if ($.global.ffdFontKey === key && $.global.ffdFontOk === false) {
        return false;
    }
    var ok = false;
    try {
        var font = app.fonts.itemByName(prefs.fontFamily + "\t" + prefs.fontStyle);
        ok = !!(font && font.isValid && font.status !== FontStatus.NOT_AVAILABLE);
    } catch (e) {
        ok = false;
    }
    $.global.ffdFontKey = key;
    $.global.ffdFontOk = ok;
    if (!ok) {
        $.global.ffdLastError = "Font is not available: " + prefs.fontFamily + " " + prefs.fontStyle;
    }
    return ok;
}

function ffdAssign(box, prefs) {
    var font = app.fonts.itemByName(prefs.fontFamily + "\t" + prefs.fontStyle);
    if (!font || !font.isValid || font.status === FontStatus.NOT_AVAILABLE) {
        throw new Error("Font is not available: " + prefs.fontFamily + " " + prefs.fontStyle);
    }
    box.appliedFont = prefs.fontFamily;
    box.fontStyle = prefs.fontStyle;
    box.fontSize = ffdDesiredSize(prefs);
    box.fontStyle = prefs.fontStyle;
}

function ffdAddBox(item, out, seen) {
    try {
        if (!item || !item.isValid) {
            return;
        }
        if (item.constructor.name !== "TextBox") {
            return;
        }
        var id = item.id;
        if (seen[id]) {
            return;
        }
        seen[id] = true;
        out.push(item);
    } catch (e) {}
}

function ffdAddMany(items, out, seen) {
    if (!items) {
        return;
    }
    var i;
    for (i = 0; i < items.length; i++) {
        ffdAddBox(items[i], out, seen);
    }
}

function ffdGrab(fn, out, seen) {
    try {
        ffdAddMany(fn(), out, seen);
    } catch (e) {}
}

function ffdCollect(doc) {
    var out = [];
    var seen = {};
    ffdGrab(function () { return doc.textBoxes.everyItem().getElements(); }, out, seen);
    ffdGrab(function () { return doc.allPageItems; }, out, seen);
    ffdGrab(function () { return doc.stories.everyItem().textBoxes.everyItem().getElements(); }, out, seen);
    ffdGrab(function () { return doc.stories.everyItem().tables.everyItem().cells.everyItem().textBoxes.everyItem().getElements(); }, out, seen);
    try {
        var masters = doc.masterSpreads.everyItem().getElements();
        var m;
        for (m = 0; m < masters.length; m++) {
            (function (master) {
                ffdGrab(function () { return master.textBoxes.everyItem().getElements(); }, out, seen);
                ffdGrab(function () { return master.allPageItems; }, out, seen);
            })(masters[m]);
        }
    } catch (e) {}
    return out;
}

function ffdWalkSelection(item, out, seen) {
    if (!item) {
        return;
    }
    try {
        if (!item.isValid) {
            return;
        }
    } catch (e) {
        return;
    }
    ffdAddBox(item, out, seen);
    try {
        if (item.pageItems) {
            var i;
            for (i = 0; i < item.pageItems.length; i++) {
                ffdWalkSelection(item.pageItems[i], out, seen);
            }
        }
    } catch (e2) {}
    try {
        if (item.states) {
            var s;
            for (s = 0; s < item.states.length; s++) {
                var kids = item.states[s].pageItems;
                var p;
                for (p = 0; p < kids.length; p++) {
                    ffdWalkSelection(kids[p], out, seen);
                }
            }
        }
    } catch (e3) {}
}

function ffdSelectedTextBoxes() {
    var out = [];
    var seen = {};
    try {
        var sel = app.selection;
        var i;
        for (i = 0; i < sel.length; i++) {
            ffdWalkSelection(sel[i], out, seen);
        }
    } catch (e) {}
    return out;
}

function ffdDocumentOf(box) {
    var parent = box;
    var guard = 0;
    while (parent && guard < 25) {
        try {
            if (parent.constructor && parent.constructor.name === "Document") {
                return parent;
            }
        } catch (e) {}
        try {
            parent = parent.parent;
        } catch (e2) {
            break;
        }
        guard++;
    }
    try {
        return app.activeDocument;
    } catch (e3) {
        return null;
    }
}

function ffdKey(doc, box) {
    return String(doc.id) + ":" + String(box.id);
}

function ffdStateMap() {
    if (!$.global.ffdBoxState) {
        $.global.ffdBoxState = {};
    }
    return $.global.ffdBoxState;
}

function ffdReadyMap() {
    if (!$.global.ffdDocReady) {
        $.global.ffdDocReady = {};
    }
    return $.global.ffdDocReady;
}

function ffdApplyEntries(entries, prefs, undoName) {
    if (!entries.length) {
        return [];
    }
    var applied = [];
    var previous = app.scriptPreferences.userInteractionLevel;
    app.scriptPreferences.userInteractionLevel = UserInteractionLevels.NEVER_INTERACT;
    try {
        app.doScript(function () {
            var i;
            for (i = 0; i < entries.length; i++) {
                try {
                    ffdAssign(entries[i].box, prefs);
                    applied.push(entries[i]);
                } catch (e) {
                    $.global.ffdLastError = e.message || String(e);
                }
            }
        }, ScriptLanguage.JAVASCRIPT, undefined, UndoModes.ENTIRE_SCRIPT, undoName);
    } finally {
        app.scriptPreferences.userInteractionLevel = previous;
    }
    var state = ffdStateMap();
    var prefSig = ffdPrefSig(prefs);
    var n;
    for (n = 0; n < applied.length; n++) {
        var info = ffdReadBox(applied[n].box);
        var prev = state[applied[n].key];
        var tries = 1;
        if (prev && prev.prefSig === prefSig) {
            tries = (prev.tries || 0) + 1;
        }
        state[applied[n].key] = {
            mode: "managed",
            signature: ffdSignature(info),
            tries: tries,
            prefSig: prefSig,
            appliedAt: new Date().getTime()
        };
    }
    if (applied.length) {
        $.global.ffdLastError = "";
    }
    return applied;
}

function ffdRemember(key, mode, info) {
    ffdStateMap()[key] = {
        mode: mode,
        signature: ffdSignature(info)
    };
}

function ffdScan() {
    if ($.global.ffdBusy) {
        return 0;
    }
    var prefs = ffdReadPrefs();
    if (!prefs.enabled) {
        return 0;
    }
    if (!app.documents.length) {
        return 0;
    }

    var fontOk = ffdFontAvailable(prefs);
    $.global.ffdBusy = true;
    var jobs = [];
    var appliedCount = 0;
    try {
        var ready = ffdReadyMap();
        var state = ffdStateMap();
        var d;
        for (d = 0; d < app.documents.length; d++) {
            var doc = app.documents[d];
            var docKey = String(doc.id);
            var firstPass = !ready[docKey];
            var boxes = ffdCollect(doc);
            var i;
            for (i = 0; i < boxes.length; i++) {
                var box = boxes[i];
                var key = ffdKey(doc, box);
                var info = ffdReadBox(box);
                var signature = ffdSignature(info);
                var record = state[key];

                if (firstPass) {
                    ffdRemember(key, "ignore", info);
                    continue;
                }
                if (!record) {
                    if (ffdIsFactory(info, prefs)) {
                        if (!ffdSame(info, prefs)) {
                            if (fontOk) {
                                jobs.push({ key: key, box: box });
                            }
                        } else {
                            ffdRemember(key, "managed", info);
                        }
                    } else {
                        ffdRemember(key, "ignore", info);
                    }
                    continue;
                }
                if (record.mode === "ignore") {
                    continue;
                }
                // InDesign creates the field as Minion Pro, and on a faster Mac it
                // often writes that default again after we set the preference.
                // A return to Minion Pro in the next few seconds is that reset.
                // A later change to Minion Pro is a Buttons and Forms edit.
                if (ffdIsFactory(info, prefs) && !ffdSame(info, prefs)) {
                    var prefSig = ffdPrefSig(prefs);
                    var samePref = record.prefSig === prefSig;
                    var tries = samePref ? (record.tries || 0) : 0;
                    var appliedAt = samePref ? (record.appliedAt || 0) : 0;
                    var age = new Date().getTime() - appliedAt;
                    if (fontOk && tries < 5 && appliedAt && age >= 700 && age < 4000) {
                        jobs.push({ key: key, box: box });
                    } else if (signature !== record.signature && age >= 4000) {
                        record.mode = "overridden";
                        record.signature = signature;
                    }
                    continue;
                }
                if (signature !== record.signature) {
                    record.mode = "overridden";
                    record.signature = signature;
                    continue;
                }
                if (record.mode === "managed" && fontOk && !ffdSame(info, prefs)) {
                    jobs.push({ key: key, box: box });
                }
            }
            ready[docKey] = true;
        }
        if (jobs.length && fontOk) {
            appliedCount = ffdApplyEntries(jobs, prefs, "Default Form Field Font").length;
        }
    } catch (e) {
        $.global.ffdLastError = e.message || String(e);
    } finally {
        $.global.ffdBusy = false;
    }
    return appliedCount;
}

function ffdStopWatcher() {
    try {
        var tasks = app.idleTasks;
        var i;
        for (i = tasks.length - 1; i >= 0; i--) {
            if (tasks[i].name === FFD_TASK_NAME) {
                tasks[i].remove();
            }
        }
    } catch (e) {}
    if ($.global.ffdOnEvent) {
        try { app.removeEventListener("afterSelectionChanged", $.global.ffdOnEvent); } catch (e1) {}
        try { app.removeEventListener("afterSelectionAttributeChanged", $.global.ffdOnEvent); } catch (e4) {}
        try { app.removeEventListener("afterOpen", $.global.ffdOnEvent); } catch (e2) {}
        try { app.removeEventListener("afterNew", $.global.ffdOnEvent); } catch (e3) {}
    }
    $.global.ffdWatching = false;
}

function ffdStartWatcher() {
    ffdStopWatcher();
    var prefs = ffdReadPrefs();
    if (!prefs.enabled) {
        return;
    }
    $.global.ffdOnEvent = function () {
        try {
            ffdScan();
        } catch (e) {
            $.global.ffdLastError = e.message || String(e);
        }
    };
    try {
        var task = app.idleTasks.add({ name: FFD_TASK_NAME, sleep: 900 });
        task.addEventListener(IdleEvent.ON_IDLE, $.global.ffdOnEvent);
    } catch (e) {
        $.global.ffdLastError = e.message || String(e);
    }
    try { app.addEventListener("afterSelectionChanged", $.global.ffdOnEvent); } catch (e2) {}
    try { app.addEventListener("afterSelectionAttributeChanged", $.global.ffdOnEvent); } catch (e5) {}
    try { app.addEventListener("afterOpen", $.global.ffdOnEvent); } catch (e3) {}
    try { app.addEventListener("afterNew", $.global.ffdOnEvent); } catch (e4) {}
    $.global.ffdWatching = true;
}

function ffdBoot() {
    try {
        if (!$.global.ffdBoxState) {
            $.global.ffdBoxState = {};
        }
        if (!$.global.ffdDocReady) {
            $.global.ffdDocReady = {};
        }
        $.global.ffdPrefs = ffdLoadPrefs();
        ffdInstallStartup();
        ffdStartWatcher();
        ffdScan();
    } catch (e) {
        $.global.ffdLastError = e.message || String(e);
        ffdLogError($.global.ffdLastError);
    }
}

function ffdGetState() {
    try {
        var prefs = ffdReadPrefs();
        return ffdResult({
            success: true,
            prefs: prefs,
            watching: !!$.global.ffdWatching,
            lastError: $.global.ffdLastError || "",
            version: String(app.version)
        });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e) });
    }
}

function ffdSortStyles(list) {
    var rank = {
        "Regular": 0,
        "Roman": 1,
        "Book": 2,
        "Medium": 3,
        "Italic": 4,
        "Bold": 5,
        "Bold Italic": 6
    };
    list.sort(function (a, b) {
        var ra = rank.hasOwnProperty(a) ? rank[a] : 50;
        var rb = rank.hasOwnProperty(b) ? rank[b] : 50;
        if (ra !== rb) {
            return ra - rb;
        }
        var al = String(a).toLowerCase();
        var bl = String(b).toLowerCase();
        if (al < bl) {
            return -1;
        }
        if (al > bl) {
            return 1;
        }
        return 0;
    });
    return list;
}

function ffdAddCatalogFace(stylesByFamily, families, family, style) {
    if (!family) {
        return;
    }
    if (!stylesByFamily[family]) {
        stylesByFamily[family] = [];
        families.push(family);
    }
    var face = style || "Regular";
    var list = stylesByFamily[family];
    var index;
    for (index = 0; index < list.length; index++) {
        if (list[index] === face) {
            return;
        }
    }
    list.push(face);
}

function ffdCatalogFromPairs(familyNames, styleNames) {
    var stylesByFamily = {};
    var families = [];
    if (!familyNames || !familyNames.length) {
        return { families: families, styles: stylesByFamily };
    }
    var count = familyNames.length;
    var index;
    for (index = 0; index < count; index++) {
        try {
            ffdAddCatalogFace(stylesByFamily, families, String(familyNames[index]), String(styleNames[index] || "Regular"));
        } catch (ignore) {}
    }
    return { families: families, styles: stylesByFamily };
}

function ffdCatalogFromFonts() {
    var stylesByFamily = {};
    var families = [];
    var fonts = app.fonts;
    var count = 0;
    try {
        count = fonts.length;
    } catch (e) {
        $.global.ffdLastError = e.message || String(e);
        return { families: families, styles: stylesByFamily };
    }
    var index;
    for (index = 0; index < count; index++) {
        try {
            var font = fonts[index];
            ffdAddCatalogFace(stylesByFamily, families, String(font.fontFamily), String(font.fontStyleName));
        } catch (ignore) {}
    }
    return { families: families, styles: stylesByFamily };
}

function ffdFinishCatalog(collected) {
    var families = collected.families;
    var stylesByFamily = collected.styles;
    families.sort(function (a, b) {
        var al = a.toLowerCase();
        var bl = b.toLowerCase();
        if (al < bl) {
            return -1;
        }
        if (al > bl) {
            return 1;
        }
        return 0;
    });
    var name;
    for (name in stylesByFamily) {
        if (stylesByFamily.hasOwnProperty(name)) {
            ffdSortStyles(stylesByFamily[name]);
        }
    }
    $.global.ffdCatalog = {
        version: 2,
        families: families,
        styles: stylesByFamily
    };
    return $.global.ffdCatalog;
}

function ffdBuildCatalog() {
    if ($.global.ffdCatalog && $.global.ffdCatalog.version === 2 && $.global.ffdCatalog.families && $.global.ffdCatalog.families.length > 1) {
        return $.global.ffdCatalog;
    }
    var collected = { families: [], styles: {} };
    try {
        var familyNames = app.fonts.everyItem().fontFamily;
        var styleNames = app.fonts.everyItem().fontStyleName;
        if (!(familyNames instanceof Array)) {
            throw new Error("InDesign did not return the font list as a list.");
        }
        collected = ffdCatalogFromPairs(familyNames, styleNames);
    } catch (e) {
        $.global.ffdLastError = e.message || String(e);
        collected = { families: [], styles: {} };
    }
    if (collected.families.length < 2) {
        var scanned = ffdCatalogFromFonts();
        if (scanned.families.length > collected.families.length) {
            collected = scanned;
        }
    }
    return ffdFinishCatalog(collected);
}

function ffdListFamilyPage(offset) {
    try {
        var catalog = ffdBuildCatalog();
        var start = Number(offset);
        if (isNaN(start) || start < 0) {
            start = 0;
        }
        var pageSize = 40;
        var slice = [];
        var index = start;
        while (index < catalog.families.length && slice.length < pageSize) {
            slice.push(catalog.families[index]);
            index++;
        }
        return ffdResult({
            success: true,
            families: slice,
            next: index,
            total: catalog.families.length,
            done: index >= catalog.families.length
        });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e), families: [], done: true, total: 0 });
    }
}

function ffdListFamilies() {
    return ffdListFamilyPage(0);
}

function ffdListStyles(family) {
    try {
        var styles = ffdBuildCatalog().styles[String(family)] || [];
        return ffdResult({ success: true, styles: styles });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e), styles: [] });
    }
}

function ffdSetPrefs(json) {
    try {
        var incoming = ffdNormalize(JSON.parse(json));
        var current = ffdReadPrefs();
        incoming.factoryFamily = current.factoryFamily;
        incoming.factoryStyle = current.factoryStyle;
        incoming.factorySize = current.factorySize;
        ffdWritePrefs(incoming);
        $.global.ffdPrefs = incoming;
        $.global.ffdFontKey = "";
        $.global.ffdFontOk = true;
        if (incoming.enabled) {
            ffdStartWatcher();
            ffdScan();
        } else {
            ffdStopWatcher();
        }
        return ffdResult({
            success: true,
            prefs: incoming,
            watching: !!$.global.ffdWatching,
            message: incoming.enabled ? "Default saved." : "Automatic font is paused."
        });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e) });
    }
}

function ffdRequireDocument() {
    if (!app.documents.length) {
        return "Open a document first.";
    }
    return "";
}

function ffdApplyToSelection() {
    try {
        var problem = ffdRequireDocument();
        if (problem) {
            return ffdResult({ success: false, message: problem });
        }
        var prefs = ffdReadPrefs();
        if (!ffdFontAvailable(prefs)) {
            return ffdResult({ success: false, message: $.global.ffdLastError || "That font is not available." });
        }
        var boxes = ffdSelectedTextBoxes();
        if (!boxes.length) {
            return ffdResult({
                success: false,
                message: "Select a text field made with Buttons and Forms."
            });
        }
        var entries = [];
        var i;
        for (i = 0; i < boxes.length; i++) {
            var doc = ffdDocumentOf(boxes[i]);
            if (!doc) {
                continue;
            }
            entries.push({ key: ffdKey(doc, boxes[i]), box: boxes[i] });
        }
        var applied = ffdApplyEntries(entries, prefs, "Apply Form Field Font");
        var count = applied.length;
        return ffdResult({
            success: count > 0,
            prefs: prefs,
            message: count > 0
                ? "Set " + count + " text field" + (count === 1 ? "" : "s") + ". A later change in Buttons and Forms will stick."
                : ($.global.ffdLastError || "Could not set the selected text fields.")
        });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e) });
    }
}

function ffdApplyToFactoryFields() {
    try {
        var problem = ffdRequireDocument();
        if (problem) {
            return ffdResult({ success: false, message: problem });
        }
        var prefs = ffdReadPrefs();
        if (!ffdFontAvailable(prefs)) {
            return ffdResult({ success: false, message: $.global.ffdLastError || "That font is not available." });
        }
        var entries = [];
        var d;
        for (d = 0; d < app.documents.length; d++) {
            var doc = app.documents[d];
            var boxes = ffdCollect(doc);
            var i;
            for (i = 0; i < boxes.length; i++) {
                var info = ffdReadBox(boxes[i]);
                if (ffdIsFactory(info, prefs) && !ffdSame(info, prefs)) {
                    entries.push({ key: ffdKey(doc, boxes[i]), box: boxes[i] });
                }
            }
        }
        if (!entries.length) {
            return ffdResult({
                success: true,
                prefs: prefs,
                message: "No text fields are still using InDesign's built-in font."
            });
        }
        var applied = ffdApplyEntries(entries, prefs, "Apply Form Field Font");
        var count = applied.length;
        return ffdResult({
            success: true,
            prefs: prefs,
            message: "Updated " + count + " untouched text field" + (count === 1 ? "" : "s") + ". Fields already restyled were left alone."
        });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e) });
    }
}

function ffdCaptureSelection() {
    try {
        var problem = ffdRequireDocument();
        if (problem) {
            return ffdResult({ success: false, message: problem });
        }
        var boxes = ffdSelectedTextBoxes();
        if (!boxes.length) {
            return ffdResult({
                success: false,
                message: "Select a text field made with Buttons and Forms."
            });
        }
        var info = ffdReadBox(boxes[0]);
        if (!info.family) {
            return ffdResult({ success: false, message: "That field does not have a readable font." });
        }
        var prefs = ffdReadPrefs();
        prefs.fontFamily = info.family;
        prefs.fontStyle = info.style || "Regular";
        if (info.size === 0) {
            prefs.sizeMode = "auto";
        } else {
            prefs.sizeMode = "fixed";
            prefs.fontSize = info.size;
        }
        prefs.enabled = true;
        ffdWritePrefs(prefs);
        $.global.ffdPrefs = prefs;
        $.global.ffdFontKey = "";
        var doc = ffdDocumentOf(boxes[0]);
        if (doc) {
            ffdRemember(ffdKey(doc, boxes[0]), "managed", info);
            ffdReadyMap()[String(doc.id)] = true;
        }
        ffdStartWatcher();
        ffdScan();
        var sizeLabel = info.size === 0 ? "Auto" : (info.size + " pt");
        return ffdResult({
            success: true,
            prefs: prefs,
            watching: !!$.global.ffdWatching,
            message: "Default is now " + info.family + " " + prefs.fontStyle + ", " + sizeLabel + "."
        });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e) });
    }
}

function ffdLearnFactory() {
    try {
        var problem = ffdRequireDocument();
        if (problem) {
            return ffdResult({ success: false, message: problem });
        }
        var boxes = ffdSelectedTextBoxes();
        if (boxes.length !== 1) {
            return ffdResult({
                success: false,
                message: "Select one brand-new text field that you have not restyled."
            });
        }
        var info = ffdReadBox(boxes[0]);
        var prefs = ffdReadPrefs();
        prefs.factoryFamily = info.family;
        prefs.factoryStyle = info.style || "Regular";
        prefs.factorySize = info.size;
        ffdWritePrefs(prefs);
        $.global.ffdPrefs = prefs;
        var doc = ffdDocumentOf(boxes[0]);
        if (doc) {
            ffdRemember(ffdKey(doc, boxes[0]), "ignore", info);
            ffdReadyMap()[String(doc.id)] = true;
        }
        var sizeLabel = info.size === 0 ? "Auto" : (info.size + " pt");
        return ffdResult({
            success: true,
            prefs: prefs,
            watching: !!$.global.ffdWatching,
            message: "Built-in default learned: " + info.family + " " + prefs.factoryStyle + ", " + sizeLabel + "."
        });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e) });
    }
}

function ffdDescribeSelection() {
    try {
        if (!app.documents.length) {
            return ffdResult({ success: true, count: 0 });
        }
        var boxes = ffdSelectedTextBoxes();
        if (!boxes.length) {
            return ffdResult({ success: true, count: 0 });
        }
        var info = ffdReadBox(boxes[0]);
        var doc = ffdDocumentOf(boxes[0]);
        var record = null;
        if (doc) {
            record = ffdStateMap()[ffdKey(doc, boxes[0])];
        }
        return ffdResult({
            success: true,
            count: boxes.length,
            family: info.family,
            style: info.style,
            size: info.size,
            managed: !!(record && record.mode === "managed"),
            overridden: !!(record && record.mode === "overridden")
        });
    } catch (e) {
        return ffdResult({ success: false, message: e.message || String(e) });
    }
}

var FFD_ENGINE_VERSION = 3;
if ($.global.ffdEngineVersion !== FFD_ENGINE_VERSION) {
    $.global.ffdEngineVersion = FFD_ENGINE_VERSION;
    $.global.ffdEngineLoaded = true;
    ffdBoot();
}
