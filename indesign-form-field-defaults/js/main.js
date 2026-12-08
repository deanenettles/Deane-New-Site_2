(function () {
    'use strict';

    var csInterface = new CSInterface();
    var enginePath = '';
    var families = [];
    var loadingForm = false;
    var saveTimer = null;
    var pollTimer = null;
    var callInFlight = false;
    var booted = false;
    var engineReady = false;

    var els = {
        enabled: document.getElementById('enabled'),
        watchState: document.getElementById('watchState'),
        fontFilter: document.getElementById('fontFilter'),
        fontFamily: document.getElementById('fontFamily'),
        fontStyle: document.getElementById('fontStyle'),
        fontSize: document.getElementById('fontSize'),
        sizeAuto: document.getElementById('sizeAuto'),
        selectionReadout: document.getElementById('selectionReadout'),
        captureBtn: document.getElementById('captureBtn'),
        applySelectedBtn: document.getElementById('applySelectedBtn'),
        applyFactoryBtn: document.getElementById('applyFactoryBtn'),
        learnBtn: document.getElementById('learnBtn'),
        factoryLabel: document.getElementById('factoryLabel'),
        statusMessage: document.getElementById('statusMessage')
    };

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function showStatus(message, type) {
        els.statusMessage.textContent = message;
        els.statusMessage.className = 'status-message ' + type;
        clearTimeout(showStatus.timer);
        showStatus.timer = setTimeout(function () {
            els.statusMessage.className = 'status-message';
        }, 6000);
    }

    function engineScript(expression, forceLoad) {
        var header = '#targetengine "FormFieldDefaults"\n';
        if (forceLoad || !engineReady) {
            var path = enginePath.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
            header += '$.evalFile(File("' + path + '"));\n';
        }
        return header + expression;
    }

    function runInDesign(expression, callback, forceLoad) {
        csInterface.evalScript(engineScript(expression, forceLoad), function (result) {
            var response;
            try {
                response = JSON.parse(result);
            } catch (e) {
                response = {
                    success: false,
                    message: result || 'No response from InDesign.'
                };
            }
            if (response && response.message && String(response.message).indexOf('Mock response') === 0) {
                callback({ success: true, mock: true });
                return;
            }
            var missing = !response.success && /undefined|EvalScript error/i.test(String(response.message || result || ''));
            if (missing && !forceLoad) {
                engineReady = false;
                runInDesign(expression, callback, true);
                return;
            }
            if (response && response.success) {
                engineReady = true;
            }
            callback(response);
        });
    }

    function formatSize(size, sizeMode) {
        if (sizeMode === 'auto' || Number(size) === 0) {
            return 'Auto';
        }
        var rounded = Math.round(Number(size) * 100) / 100;
        return rounded + ' pt';
    }

    function currentPrefs() {
        return {
            enabled: els.enabled.checked,
            fontFamily: els.fontFamily.value,
            fontStyle: els.fontStyle.value,
            fontSize: parseFloat(els.fontSize.value),
            sizeMode: els.sizeAuto.checked ? 'auto' : 'fixed'
        };
    }

    function setWatchState(prefs, watching) {
        if (!prefs || !prefs.enabled) {
            els.watchState.textContent = 'Paused. New text fields keep InDesign’s built-in font.';
            els.watchState.className = 'watch-state';
            return;
        }
        if (watching === false) {
            els.watchState.textContent = 'Saved. Restart InDesign if new fields do not pick this up.';
            els.watchState.className = 'watch-state';
            return;
        }
        var style = prefs.fontStyle ? ' ' + prefs.fontStyle : '';
        els.watchState.textContent = 'Watching. New text fields use ' + prefs.fontFamily + style + ', ' + formatSize(prefs.fontSize, prefs.sizeMode) + '.';
        els.watchState.className = 'watch-state on';
    }

    function renderFamilies(selected) {
        var filter = (els.fontFilter.value || '').toLowerCase();
        var matches = [];
        var i;
        for (i = 0; i < families.length; i++) {
            if (!filter || families[i].toLowerCase().indexOf(filter) !== -1) {
                matches.push(families[i]);
            }
        }
        if (selected && matches.indexOf(selected) === -1) {
            matches.unshift(selected);
        }
        var limited = matches.slice(0, 250);
        var html = '';
        for (i = 0; i < limited.length; i++) {
            html += '<option value="' + escapeHtml(limited[i]) + '">' + escapeHtml(limited[i]) + '</option>';
        }
        if (matches.length > limited.length) {
            html += '<option disabled>Keep typing to narrow ' + matches.length + ' fonts…</option>';
        }
        if (!limited.length) {
            html = '<option disabled>No matching fonts</option>';
        }
        els.fontFamily.innerHTML = html;
        if (selected && limited.indexOf(selected) !== -1) {
            els.fontFamily.value = selected;
        }
    }

    function renderStyles(styles, selected) {
        var list = styles && styles.length ? styles.slice() : (selected ? [selected] : ['Regular']);
        if (selected && list.indexOf(selected) === -1) {
            list.unshift(selected);
        }
        var html = '';
        for (var i = 0; i < list.length; i++) {
            html += '<option value="' + escapeHtml(list[i]) + '">' + escapeHtml(list[i]) + '</option>';
        }
        els.fontStyle.innerHTML = html;
        if (selected) {
            els.fontStyle.value = selected;
        }
    }

    function updateFactoryLabel(prefs) {
        if (!prefs) {
            return;
        }
        els.factoryLabel.textContent = prefs.factoryFamily + ' ' + (prefs.factoryStyle || 'Regular') + ' ' + formatSize(prefs.factorySize, 'fixed');
    }

    function applyPrefsToForm(prefs) {
        loadingForm = true;
        els.enabled.checked = !!prefs.enabled;
        els.fontSize.value = prefs.fontSize;
        els.sizeAuto.checked = prefs.sizeMode === 'auto';
        els.fontSize.disabled = els.sizeAuto.checked;
        renderFamilies(prefs.fontFamily);
        renderStyles([prefs.fontStyle || 'Regular'], prefs.fontStyle || 'Regular');
        updateFactoryLabel(prefs);
        setWatchState(prefs, true);
        loadingForm = false;
    }

    function loadFamilyPages(offset, done) {
        runInDesign('ffdListFamilyPage(' + offset + ')', function (response) {
            if (response.mock) {
                done();
                return;
            }
            if (!response.success) {
                showStatus(response.message || 'Could not read the font list.', 'error');
                done();
                return;
            }
            var batch = response.families || [];
            var i;
            for (i = 0; i < batch.length; i++) {
                if (families.indexOf(batch[i]) === -1) {
                    families.push(batch[i]);
                }
            }
            if (!response.done && response.next !== offset) {
                if (response.total) {
                    els.fontFilter.placeholder = 'Loading fonts… ' + families.length + ' of ' + response.total;
                }
                loadFamilyPages(response.next, done);
                return;
            }
            done();
        });
    }

    function loadStyles(family, selectedStyle, done) {
        runInDesign('ffdListStyles(' + JSON.stringify(family) + ')', function (response) {
            if (response.mock) {
                renderStyles(['Regular', 'Bold', 'Italic', 'Bold Italic'], selectedStyle || 'Regular');
                if (done) {
                    done();
                }
                return;
            }
            if (!response.success) {
                renderStyles([], selectedStyle);
                if (done) {
                    done();
                }
                return;
            }
            renderStyles(response.styles, selectedStyle);
            if (done) {
                done();
            }
        });
    }

    function savePrefs() {
        if (loadingForm || !booted) {
            return;
        }
        var prefs = currentPrefs();
        if (!prefs.fontFamily || !prefs.fontStyle) {
            return;
        }
        if (prefs.sizeMode !== 'auto' && !(prefs.fontSize >= 1 && prefs.fontSize <= 1296)) {
            showStatus('Enter a font size between 1 and 1296 points, or choose Auto.', 'error');
            return;
        }
        runInDesign('ffdSetPrefs(' + JSON.stringify(JSON.stringify(prefs)) + ')', function (response) {
            if (response.mock) {
                setWatchState(prefs, true);
                return;
            }
            if (!response.success) {
                showStatus(response.message || 'Could not save the preference.', 'error');
                return;
            }
            if (response.prefs) {
                updateFactoryLabel(response.prefs);
                setWatchState(response.prefs, response.watching);
            }
        });
    }

    function scheduleSave() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(savePrefs, 200);
    }

    function describeSelection(info) {
        if (!info || !info.count) {
            els.selectionReadout.textContent = 'No text field selected.';
            return;
        }
        var noun = info.count === 1 ? 'text field' : 'text fields';
        var line = info.count + ' ' + noun + ' selected';
        if (info.family) {
            line += ': ' + info.family + (info.style ? ' ' + info.style : '') + ', ' + formatSize(info.size, info.size === 0 ? 'auto' : 'fixed');
        }
        if (info.overridden) {
            line += '. Buttons and Forms override — left as is.';
        } else if (info.managed) {
            line += '. Using this default.';
        }
        els.selectionReadout.textContent = line;
    }

    function refreshSelection() {
        if (!booted || callInFlight) {
            return;
        }
        runInDesign('ffdScan(); ffdDescribeSelection()', function (response) {
            if (response.mock || !response.success) {
                return;
            }
            describeSelection(response);
        });
    }

    function withBusy(button, label, work) {
        if (callInFlight) {
            return;
        }
        callInFlight = true;
        var previous = button.innerHTML;
        button.disabled = true;
        button.textContent = label;
        work(function () {
            callInFlight = false;
            button.disabled = false;
            button.innerHTML = previous;
            refreshSelection();
        });
    }

    function handleAction(response, done) {
        if (response.mock) {
            showStatus('Preview only. Open the panel inside InDesign to apply fonts.', 'error');
            done();
            return;
        }
        if (!response.success) {
            showStatus(response.message || 'InDesign could not update the text fields.', 'error');
            done();
            return;
        }
        if (response.prefs) {
            loadingForm = true;
            els.fontFilter.value = '';
            applyPrefsToForm(response.prefs);
            loadStyles(response.prefs.fontFamily, response.prefs.fontStyle, function () {
                loadingForm = false;
            });
        }
        showStatus(response.message, 'success');
        done();
    }

    function loadPreview() {
        families = ['Arial', 'Georgia', 'Helvetica', 'Minion Pro', 'Myriad Pro'];
        booted = true;
        applyPrefsToForm({
            enabled: true,
            fontFamily: 'Helvetica',
            fontStyle: 'Regular',
            fontSize: 10,
            sizeMode: 'fixed',
            factoryFamily: 'Minion Pro',
            factoryStyle: 'Regular',
            factorySize: 12
        });
        renderStyles(['Regular', 'Bold', 'Italic', 'Bold Italic'], 'Regular');
        els.selectionReadout.textContent = 'Preview outside InDesign. Fonts load when the panel opens in InDesign.';
    }

    function boot() {
        runInDesign('ffdGetState()', function (state) {
            if (state.mock) {
                loadPreview();
                return;
            }
            if (!state.success) {
                els.watchState.textContent = state.message || 'Could not start the InDesign watcher.';
                showStatus(state.message || 'Could not load Form Field Type.', 'error');
                return;
            }
            families = [];
            els.fontFilter.placeholder = 'Loading fonts…';
            loadFamilyPages(0, function () {
                var prefs = state.prefs;
                if (families.length) {
                    els.fontFilter.placeholder = 'Search ' + families.length + ' fonts';
                } else {
                    els.fontFilter.placeholder = 'Search fonts';
                    showStatus('InDesign did not return a font list.', 'error');
                }
                applyPrefsToForm(prefs);
                loadStyles(prefs.fontFamily, prefs.fontStyle, function () {
                    booted = true;
                    setWatchState(prefs, state.watching);
                    if (state.lastError) {
                        showStatus(state.lastError, 'error');
                    }
                    refreshSelection();
                });
            });
        });
    }

    function applyTheme() {
        var hostEnv = csInterface.getHostEnvironment();
        if (hostEnv && hostEnv.appSkinInfo && hostEnv.appSkinInfo.panelBackgroundColor) {
            var bg = hostEnv.appSkinInfo.panelBackgroundColor.color;
            if (bg && (bg.red + bg.green + bg.blue) / 3 > 127) {
                document.body.classList.add('light-theme');
            }
        }
    }

    function init() {
        applyTheme();
        enginePath = csInterface.getSystemPath(SystemPath.EXTENSION);
        if (enginePath) {
            enginePath = enginePath.replace(/\\/g, '/') + '/jsx/engine.jsx';
        } else {
            enginePath = decodeURIComponent(window.location.href.replace(/^file:\/\//, '').replace(/\/index\.html.*$/, '/jsx/engine.jsx'));
        }

        els.enabled.addEventListener('change', savePrefs);
        els.fontFilter.addEventListener('input', function () {
            renderFamilies(els.fontFamily.value);
        });
        els.fontFamily.addEventListener('change', function () {
            var family = els.fontFamily.value;
            renderFamilies(family);
            loadStyles(family, '', function () {
                scheduleSave();
            });
        });
        els.fontStyle.addEventListener('change', scheduleSave);
        els.fontSize.addEventListener('input', scheduleSave);
        els.sizeAuto.addEventListener('change', function () {
            els.fontSize.disabled = els.sizeAuto.checked;
            savePrefs();
        });

        els.captureBtn.addEventListener('click', function () {
            withBusy(els.captureBtn, 'Reading…', function (done) {
                runInDesign('ffdCaptureSelection()', function (response) {
                    handleAction(response, done);
                });
            });
        });

        els.applySelectedBtn.addEventListener('click', function () {
            withBusy(els.applySelectedBtn, 'Applying…', function (done) {
                runInDesign('ffdApplyToSelection()', function (response) {
                    handleAction(response, done);
                });
            });
        });

        els.applyFactoryBtn.addEventListener('click', function () {
            var proceed = window.confirm('Update every text field that still uses InDesign’s built-in font? Fields you already changed in Buttons and Forms are left alone.');
            if (!proceed) {
                return;
            }
            withBusy(els.applyFactoryBtn, 'Applying…', function (done) {
                runInDesign('ffdApplyToFactoryFields()', function (response) {
                    handleAction(response, done);
                });
            });
        });

        els.learnBtn.addEventListener('click', function () {
            withBusy(els.learnBtn, 'Learning…', function (done) {
                runInDesign('ffdLearnFactory()', function (response) {
                    handleAction(response, done);
                });
            });
        });

        boot();
        pollTimer = setInterval(refreshSelection, 1200);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
