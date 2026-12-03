/* HEUTE Tutorials: drives the real HEUTE HQ inside the page with sample clients, records the tab and narrates each step. */
(function () {
	'use strict';
	var C = window.HEUTETUT;
	if (!C) { return; }

	var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
	var aborted = false;

	/* ---------------------------------------------------------------- API */
	function api(path, opts) {
		opts = opts || {};
		var headers = Object.assign({ 'X-WP-Nonce': C.nonce }, opts.headers || {});
		return fetch(C.rest + path, Object.assign({ credentials: 'same-origin' }, opts, { headers: headers }))
			.then(function (r) {
				return r.json().catch(function () { return {}; }).then(function (j) {
					if (!r.ok) { throw new Error(j.message || ('Request failed (' + r.status + ')')); }
					return j;
				});
			});
	}
	function post(path, body) {
		return api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
	}

	/* -------------------------------------------------------------- Panel */
	var panel = document.createElement('div');
	panel.className = 'ymlk-panel';
	panel.innerHTML = '<div class="ymlk-panel-card"><h2></h2><div class="ymlk-panel-body"></div><div class="ymlk-panel-actions"></div></div>';
	document.body.appendChild(panel);

	function showPanel(title, html, buttons) {
		panel.querySelector('h2').textContent = title;
		panel.querySelector('.ymlk-panel-body').innerHTML = html || '';
		var a = panel.querySelector('.ymlk-panel-actions');
		a.innerHTML = '';
		(buttons || []).forEach(function (b) {
			var el = document.createElement(b.href ? 'a' : 'button');
			el.className = 'button ' + (b.primary ? 'button-primary' : '');
			el.textContent = b.label;
			if (b.href) { el.href = b.href; if (b.download) { el.setAttribute('download', typeof b.download === 'string' ? b.download : ''); } }
			if (b.onClick) { el.addEventListener('click', b.onClick); }
			a.appendChild(el);
		});
		panel.classList.add('is-open');
	}
	function hidePanel() { panel.classList.remove('is-open'); }
	function esc(s) { var d = document.createElement('div'); d.textContent = String(s); return d.innerHTML; }

	/* -------------------------------------------------------------- Stage */
	var stage = document.createElement('div');
	stage.className = 'ymlk-stage';
	stage.innerHTML =
		'<div class="ymlk-addr"><span class="ymlk-dots"><i></i><i></i><i></i></span>' +
		'<span class="ymlk-url"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 1 1 6 0v3H9z"/></svg><b></b></span></div>' +
		'<div class="ymlk-wrap"><iframe class="ymlk-frame" title="Tutorial"></iframe>' +
		'<div class="ymlk-hl"></div>' +
		'<div class="ymlk-cursor"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M4 2l16 10.5-7.2 1.4L17 22l-3.2 1.4-4.1-8.2L4 20z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>' +
		'<div class="ymlk-caption"><span></span></div></div>';
	document.body.appendChild(stage);
	var frame = stage.querySelector('.ymlk-frame');
	var wrap = stage.querySelector('.ymlk-wrap');
	var cursor = stage.querySelector('.ymlk-cursor');
	var hl = stage.querySelector('.ymlk-hl');
	var caption = stage.querySelector('.ymlk-caption');
	var urlText = stage.querySelector('.ymlk-url b');
	var addrOverride = null;

	function setCaption(t) {
		caption.querySelector('span').textContent = t || '';
		caption.classList.toggle('is-on', !!t);
	}

	/* ------------------------------------------------- Frame helpers (h) */
	var h = {
		doc: function () { return frame.contentDocument; },
		win: function () { return frame.contentWindow; },
		loaded: function () {
			return new Promise(function (resolve) {
				frame.addEventListener('load', function on() { frame.removeEventListener('load', on); resolve(); });
			});
		},
		afterLoad: function () {
			var w = h.win(), d = h.doc();
			if (!w || !d) { return; }
			try {
				w.confirm = function () { return true; };
				w.alert = function () {};
				w.onbeforeunload = null;
				if (w.jQuery) { w.jQuery(w).off('beforeunload'); }
			} catch (e) { /* ignore */ }
			var st = d.createElement('style');
			// Hide links that only make sense for the person recording (WordPress admin), so the video shows HQ as the team sees it.
			st.textContent = '.hq-side-foot a[href*="/wp-admin"]{display:none!important}html{scroll-behavior:smooth}';
			d.head && d.head.appendChild(st);
			d.addEventListener('keydown', onKey, true);
			try {
				w.print = function () {};
				w.open = function () { return null; };
				w.addEventListener('hashchange', function () { addrOverride = null; h.showUrl(); });
				h.persona(d, w);
			} catch (e2) { /* ignore */ }
			addrOverride = h._pendingAddr || null;
			h._pendingAddr = null;
			h.showUrl();
		},
		showUrl: function () {
			var u = addrOverride;
			if (!u) { try { u = h.win().location.href; } catch (e) { u = ''; } }
			urlText.textContent = u.replace(/^https?:\/\//, '').replace(/[?&]ymlk_tr_demo=1/, '');
		},
		addr: function (u) { addrOverride = u; h.showUrl(); },
		/* Loads a page and shows a different (the real, public) address in the address bar. */
		goAs: function (url, display) {
			return h.go(url, display);
		},
		/* Clicks a link without following it (used on the logged-out preview pages). */
		clickStay: function (target) {
			return h.el(target).then(function (el) {
				var stop = function (e) { e.preventDefault(); };
				el.addEventListener('click', stop, true);
				var f = el.form || (el.closest && el.closest('form'));
				if (f) { f.addEventListener('submit', stop, true); }
				return h.click(el);
			});
		},
		go: function (url, display) {
			var cur = '';
			try { cur = h.win().location.href; } catch (e) { /* ignore */ }
			if (cur === url) { if (display) { h.addr(display); } return Promise.resolve(); }
			if (cur && url.indexOf('#') > -1 && cur.split('#')[0] === url.split('#')[0]) {
				h.win().location.hash = url.split('#')[1];
				return sleep(300).then(function () { return h.ready(); });
			}
			var p = h.loaded();
			h._pendingAddr = display || null;
			urlText.textContent = (display || url).replace(/^https?:\/\//, '');
			frame.src = url;
			return p.then(function () { h.afterLoad(); return sleep(500); });
		},
		find: function (target) {
			var d = h.doc();
			if (!d) { return null; }
			if (target && target.nodeType) { return target; }
			if (typeof target === 'function') { return target(d); }
			var list = String(target).split('||');
			for (var i = 0; i < list.length; i++) {
				var el = d.querySelector(list[i].trim());
				if (el) { return el; }
			}
			return null;
		},
		visible: function (target) {
			var el = h.find(target);
			return !!(el && el.getClientRects().length && h.win().getComputedStyle(el).visibility !== 'hidden');
		},
		el: function (target, timeout) {
			var end = Date.now() + (timeout || 15000);
			return new Promise(function (resolve, reject) {
				(function poll() {
					if (aborted) { return reject(new Error('aborted')); }
					var el = h.find(target);
					if (el) { return resolve(el); }
					if (Date.now() > end) { return reject(new Error('Could not find ' + (typeof target === 'function' ? 'an element' : '"' + target + '"') + ' on ' + urlText.textContent)); }
					setTimeout(poll, 150);
				})();
			});
		},
		moveTo: function (el) {
			clearInterval(h._track);
			h._track = setInterval(function () { if (hl.style.opacity !== '0' && el.isConnected) { h.place(el, true); } }, 150);
			h.place(el, false);
		},
		place: function (el, onlyBox) {
			var r = h.rect(el);
			var x = Math.max(4, Math.min(wrap.clientWidth - 4, r.left + Math.min(r.width / 2, 160)));
			var y = Math.max(4, Math.min(wrap.clientHeight - 4, r.top + Math.min(r.height / 2, 40)));
			if (!onlyBox) { cursor.style.transform = 'translate(' + x + 'px,' + y + 'px)'; }
			hl.style.cssText = 'opacity:1;left:' + (r.left - 6) + 'px;top:' + (r.top - 6) + 'px;width:' + (r.width + 12) + 'px;height:' + (r.height + 12) + 'px';
		},
		/* For a row of links (like All | Processing) use the area the links cover, not the whole line. */
		rect: function (el) {
			var r = el.getBoundingClientRect();
			if (el.matches && el.matches('.subsubsub') && el.children.length) {
				var a = el.children[0].getBoundingClientRect(), b = el.children[el.children.length - 1].getBoundingClientRect();
				return { left: a.left, top: Math.min(a.top, b.top), width: b.right - a.left, height: Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top) };
			}
			return r;
		},
		/* Draws a dropdown list on screen (native dropdown lists are never captured by tab recording). */
		openList: function (sel) {
			return h.el(sel).then(function (el) {
				var shown = (el.nextElementSibling && el.nextElementSibling.classList.contains('select2')) ? el.nextElementSibling : el;
				return h.point(shown, { hold: 300 }).then(function () {
					var r = shown.getBoundingClientRect();
					var box = document.createElement('div');
					box.className = 'ymlk-list';
					[].forEach.call(el.options || [], function (o) {
						var i = document.createElement('div');
						i.textContent = o.text;
						i.setAttribute('data-v', o.value);
						if (o.selected) { i.className = 'is-sel'; }
						box.appendChild(i);
					});
					box.style.left = r.left + 'px';
					box.style.top = (r.bottom + 2) + 'px';
					box.style.minWidth = r.width + 'px';
					cursor.classList.add('is-click');
					setTimeout(function () { cursor.classList.remove('is-click'); }, 350);
					h.unhighlight();
					wrap.appendChild(box);
					h._list = { box: box, el: el };
					return sleep(400);
				});
			});
		},
		pickList: function (re, fallback) {
			var L = h._list;
			if (!L) { return Promise.resolve(); }
			var target = null;
			[].forEach.call(L.box.children, function (i) { if (!target && re.test(i.textContent)) { target = i; } });
			if (!target && typeof fallback === 'number') { target = L.box.children[fallback] || null; }
			var close = function () { L.box.remove(); h._list = null; };
			if (!target) { close(); return Promise.resolve(); }
			var r = target.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
			cursor.style.transform = 'translate(' + (r.left - wr.left + 40) + 'px,' + (r.top - wr.top + r.height / 2) + 'px)';
			return sleep(800).then(function () {
				target.classList.add('is-hover');
				return sleep(500);
			}).then(function () {
				cursor.classList.add('is-click');
				setTimeout(function () { cursor.classList.remove('is-click'); }, 350);
				L.el.value = target.getAttribute('data-v');
				L.el.dispatchEvent(new (h.win().Event)('change', { bubbles: true }));
				close();
				return sleep(600);
			});
		},
		/* Resolves once the element has stopped moving (smooth scrolling finished). */
		settle: function (el) {
			var last = null, same = 0, end = Date.now() + 2500;
			return new Promise(function (resolve) {
				(function check() {
					var r = el.getBoundingClientRect();
					var k = Math.round(r.top) + ':' + Math.round(r.left);
					same = (k === last) ? same + 1 : 0;
					last = k;
					if (same >= 3 || Date.now() > end) { return resolve(); }
					setTimeout(check, 80);
				})();
			});
		},
		point: function (target, opts) {
			opts = opts || {};
			return h.el(target).then(function (el) {
				el.scrollIntoView({ block: opts.block || 'center', behavior: 'smooth' });
				return sleep(150).then(function () { return h.settle(el); }).then(function () { h.moveTo(el); return sleep(opts.hold || 850); }).then(function () { return el; });
			});
		},
		unhighlight: function () { clearInterval(h._track); hl.style.opacity = '0'; },
		click: function (target) {
			return h.point(target, { hold: 600 }).then(function (el) {
				cursor.classList.add('is-click');
				setTimeout(function () { cursor.classList.remove('is-click'); }, 350);
				el.focus && el.focus();
				el.click();
				h.unhighlight();
				return sleep(350).then(function () { return el; });
			});
		},
		clickNav: function (target) {
			var p = h.loaded();
			return h.click(target).then(function () { return p; }).then(function () { h.afterLoad(); return sleep(600); });
		},
		type: function (target, text, opts) {
			opts = opts || {};
			return h.point(target, { hold: 350 }).then(function (el) {
				el.focus();
				var Ev = h.win().Event;
				if (opts.clear) { el.value = ''; el.dispatchEvent(new Ev('input', { bubbles: true })); }
				var chars = String(text).split('');
				var i = 0;
				return (function next() {
					if (aborted || i >= chars.length) {
						el.dispatchEvent(new Ev('change', { bubbles: true }));
						h.unhighlight();
						return sleep(250);
					}
					el.value += chars[i++];
					el.dispatchEvent(new Ev('input', { bubbles: true }));
					return sleep(opts.speed || 55).then(next);
				})();
			});
		},
		/* Types into the WordPress classic editor (TinyMCE) or its plain-text tab. */
		editor: function (id, text) {
			var w = h.win();
			var ed = w.tinymce && w.tinymce.get(id);
			if (ed && !ed.isHidden()) {
				return h.point('#wp-' + id + '-wrap', { hold: 300 }).then(function () {
					var words = text.split(' ');
					var i = 0;
					ed.focus();
					return (function next() {
						if (aborted || i >= words.length) { ed.save(); h.unhighlight(); return sleep(250); }
						i++;
						ed.setContent('<p>' + esc(words.slice(0, i).join(' ')) + '</p>');
						ed.selection.select(ed.getBody(), true);
						ed.selection.collapse(false);
						return sleep(130).then(next);
					})();
				});
			}
			return h.type('#' + id, text, { speed: 30 });
		},
		hover: function (target, cls) {
			return h.el(target).then(function (el) { el.classList.add(cls || 'visible'); return el; });
		},
		row: function (text) {
			return function (d) {
				var rows = d.querySelectorAll('#the-list tr, .wp-list-table tbody tr');
				for (var i = 0; i < rows.length; i++) { if (rows[i].textContent.indexOf(text) !== -1) { return rows[i]; } }
				return null;
			};
		},
		rowLink: function (text, sel) {
			return function (d) {
				var row = h.row(text)(d);
				return row ? row.querySelector(sel) : null;
			};
		},
		/* HEUTE HQ: waits until a screen has finished loading (and optionally until an element is there). */
		ready: function (sel, timeout) {
			return h.until(function (d) {
				if (d.querySelector('.hq-boot, .hq-view > .hq-loading')) { return null; }
				if (sel) { var el = h.find(sel); return el && el.getClientRects().length ? el : null; }
				return d.querySelector('.hq-view > *, .hq-login-card');
			}, timeout).then(function () { return sleep(400); });
		},
		/* Shows the recording person's name and email as a sample team member ("persona"), everywhere in HQ. */
		persona: function (d, w) {
			var D = h._data;
			if (!D || !d.body) { return; }
			var swaps = [[D.realName, D.persona], [D.realEmail, D.personaEmail]].filter(function (x) { return x[0] && x[0] !== x[1]; });
			var first = (D.realName || '').split(' ')[0], pFirst = D.persona.split(' ')[0];
			function fix() {
				var walk = d.createTreeWalker(d.body, 4, null), n;
				while ((n = walk.nextNode())) {
					var t = n.nodeValue, o = t;
					swaps.forEach(function (x) { if (t.indexOf(x[0]) > -1) { t = t.split(x[0]).join(x[1]); } });
					if (first && /^Good (morning|afternoon|evening), /.test(t)) { t = t.replace(/, .+$/, ', ' + pFirst); }
					if (t !== o) { n.nodeValue = t; }
				}
				var role = d.querySelector('.hq-me-text span');
				if (role && role.textContent !== D.role) { role.textContent = D.role; }
			}
			fix();
			if (w.MutationObserver) { new w.MutationObserver(fix).observe(d.body, { childList: true, subtree: true, characterData: true }); }
		},
		/* First visible element matching a selector whose text contains the given words. */
		text: function (sel, words) {
			return function (d) {
				var all = d.querySelectorAll(sel);
				for (var i = 0; i < all.length; i++) { if (all[i].textContent.indexOf(words) > -1 && all[i].getClientRects().length) { return all[i]; } }
				return null;
			};
		},
		/* The card (section) whose heading says the given words. */
		section: function (words) {
			return function (d) {
				var hs = d.querySelectorAll('.hq-card h2');
				for (var i = 0; i < hs.length; i++) { if (hs[i].textContent.indexOf(words) > -1) { return hs[i].closest('.hq-card'); } }
				return null;
			};
		},
		/* A table row that mentions the given words. */
		trow: function (words) { return h.text('.hq-table tbody tr', words); },
		until: function (fn, timeout) {
			var end = Date.now() + (timeout || 15000);
			return new Promise(function (resolve, reject) {
				(function poll() {
					if (aborted) { return reject(new Error('aborted')); }
					var d = h.doc(), v = null;
					try { v = d && fn(d); } catch (e) { v = null; }
					if (v) { return resolve(v); }
					if (Date.now() > end) { return reject(new Error('The page did not finish loading on ' + urlText.textContent)); }
					setTimeout(poll, 150);
				})();
			});
		},
		/* Clicks something that opens another Store Manager screen, then waits for that screen. */
		clickView: function (target, readySel) {
			return h.click(target).then(function () { return sleep(300); }).then(function () { return h.ready(readySel); });
		},
		/* Types into the Store Manager description box (a rich-text area, not a normal input). */
		typeRich: function (target, text) {
			return h.point(target, { hold: 350 }).then(function (el) {
				var words = String(text).split(' '), i = 0, Ev = h.win().Event;
				el.focus();
				return (function next() {
					if (aborted || i >= words.length) { h.unhighlight(); return sleep(250); }
					i++;
					el.textContent = words.slice(0, i).join(' ');
					el.dispatchEvent(new Ev('input', { bubbles: true }));
					return sleep(120).then(next);
				})();
			});
		},
		/* The n-th element matching a selector (n starts at 0; -1 = last). */
		nth: function (sel, n) {
			return function (d) { var all = d.querySelectorAll(sel); return all[n < 0 ? all.length + n : n] || null; };
		},
		/* The white card that contains a given element. */
		card: function (sel) {
			return function (d) { var e = d.querySelector(sel); return e ? e.closest('.hq-card') : null; };
		},
		/* The switch (label) that wraps a hidden checkbox. */
		label: function (sel) {
			return function (d) { var e = d.querySelector(sel); return e ? e.closest('label') : null; };
		},
		/* Sets a value that can't be typed letter by letter (e.g. a date), with the cursor pointing at it. */
		setValue: function (target, value) {
			return h.point(target, { hold: 500 }).then(function (el) {
				var Ev = h.win().Event;
				el.value = value;
				el.dispatchEvent(new Ev('input', { bubbles: true }));
				el.dispatchEvent(new Ev('change', { bubbles: true }));
				h.unhighlight();
				return sleep(500);
			});
		},
		wait: sleep
	};


	/* ----------------------------------------------------------- Narration */
	var audio = new Audio();
	var clips = {};
	function speak(text) {
		if (!text) { return Promise.resolve(); }
		var url = clips[text];
		if (!url) {
			var ms = Math.max(2200, text.split(' ').length * 330);
			return sleep(ms);
		}
		return new Promise(function (resolve) {
			var done = false;
			var finish = function () { if (!done) { done = true; resolve(); } };
			audio.onended = finish;
			audio.onerror = finish;
			audio.src = url;
			audio.play().catch(finish);
		});
	}
	function stopAudio() { try { audio.pause(); } catch (e) { /* ignore */ } }

	/* ----------------------------------------------------------- Tutorials */
	// Selectors are HEUTE HQ's own screens (HEUTE Core: assets/hq.js, hq-vault.js, hq-content.js).
	var NAVI = function (key) { return '.hq-nav-item[data-key="' + key + '"]'; };
	var TOPBTN = function (words) { return h.text('.hq-top-actions .hq-btn', words); };
	var MODAL_GO = '.hq-modal-foot .hq-btn:last-child';
	var MODAL_CANCEL = function (d) { var b = d.querySelectorAll('.hq-modal-foot .hq-btn'); for (var i = 0; i < b.length; i++) { if (/Cancel/.test(b[i].textContent)) { return b[i]; } } return null; };
	function nav(key, readySel) { return h.click(NAVI(key)).then(function () { return sleep(300); }).then(function () { return h.ready(readySel); }); }
	function toastOk() { return h.until(function (d) { return d.querySelector('.hq-toast'); }, 8000).catch(function () { /* ignore */ }).then(function () { return sleep(900); }); }
	function modalOpen() { return h.ready('.hq-modal'); }
	function modalClosed() { return h.until(function (d) { return d.querySelector('.hq-modal') ? null : d.body; }, 10000).then(function () { return sleep(400); }); }
	/* Wakes HQ's live updates straight away (instead of waiting up to 15 seconds). */
	function pokeLive() {
		try { var d = h.doc(); d.dispatchEvent(new (h.win().Event)('visibilitychange')); } catch (e) { /* ignore */ }
	}

	var TUTORIALS = {

		/* ================= EVERYONE ================= */

		login: function (d) {
			var hq = d.hq + '#/overview';
			return { start: d.preview.login, addr: d.hq, steps: [
				{ say: 'HEUTE HQ is where the team manages bookings, clients, documents and messages. To open it, type your website address followed by forward slash heute dash h q. You can see the full address at the top of the screen. Bookmark it, so it is always one click away.', run: function () { return h.ready('.hq-login-card').then(function () { return h.point('.hq-login-card', { hold: 2000 }); }); } },
				{ say: 'Type the email address of your HEUTE HQ account.', run: function () { return h.type('input[name="hc_log"]', d.personaEmail); } },
				{ say: 'Then type your password. It shows as dots, so nobody can read it over your shoulder.', run: function () { return h.type('input[name="hc_pwd"]', 'MyPassword123'); } },
				{ say: 'On your own computer, tick Keep me signed in. On a shared computer, leave it unticked.', run: function () { return h.click('input[name="rememberme"]'); } },
				{ say: 'Now click Sign in.', run: function () { return h.clickStay('.hq-login-card button[type="submit"]').then(function () { return h.goAs(d.preview.code, d.hq); }); } },
				{ say: 'If two-step sign-in is switched on for your account, HQ now asks for a code. Open your authenticator app on your phone and type the six-digit code for HEUTE HQ.', need: '.hq-code-input', run: function () { return h.type('.hq-code-input', '482913', { speed: 120 }); } },
				{ say: 'Lost your phone? Use one of your recovery codes instead, or ask an admin to reset two-step sign-in for you.', need: '.hq-small-note', run: function () { return h.point('.hq-small-note', { hold: 1500 }); } },
				{ say: 'Click Verify and sign in.', run: function () { return h.clickStay('.hq-login-card button[type="submit"]').then(function () { return h.go(hq); }).then(function () { return h.ready('.hq-kpis'); }); } },
				{ say: 'You are in. This is HEUTE HQ. The menu on the left takes you to everything: your Overview, Bookings, Clients, Documents and Messages.', run: function () { return h.point('.hq-nav', { hold: 2600 }); } },
				{ say: 'If you ever forget your password, click Forgot password on the sign-in page.', run: function () { return h.goAs(d.preview.login, d.hq).then(function () { return h.point('a[href*="hq=forgot"]', { hold: 1200 }); }); } },
				{ say: 'Enter your email address and click Send reset link. You will get an email with a link to choose a new password. The link works once and expires after twenty-four hours.', run: function () {
					return h.goAs(d.preview.forgot, d.forgotUrl).then(function () { return h.type('input[name="email"]', d.personaEmail); }).then(function () { return h.point('.hq-login-card button[type="submit"]', { hold: 1500 }); });
				} },
				{ say: 'When you have finished, sign out with the button next to your name at the bottom of the menu. Always sign out on a shared computer.', run: function () { return h.go(hq).then(function () { return h.ready('.hq-kpis'); }).then(function () { return h.point('.hq-me', { hold: 2200 }); }); } }
			] };
		},

		two_step: function (d) {
			var showCodes = function () {
				var doc = h.doc();
				[].forEach.call(doc.querySelectorAll('.hq-login-card > p, .hq-login-card > ol, .hq-login-card > form, .hq-login-card > .hq-qr'), function (n) { n.style.display = 'none'; });
				var c = doc.querySelector('.ht-codes'); if (c) { c.style.display = 'block'; }
				return sleep(600);
			};
			return { start: d.hq + '#/overview', steps: [
				{ say: 'Two-step sign-in protects your account. Even if someone learns your password, they cannot get in without your phone. You can see whether it is on at the bottom of the menu.', run: function () { return h.ready('.hq-kpis').then(function () { return h.point('.hq-side-link[href*="security"]', { hold: 1600 }); }); } },
				{ say: 'Click Two-step sign-in.', run: function () { return h.clickStay('.hq-side-link[href*="security"]').then(function () { return h.goAs(d.preview.security, d.hq + '?security=1'); }); } },
				{ say: 'First, install an authenticator app on your phone. Google Authenticator, Microsoft Authenticator or Authy all work.', run: function () { return h.ready('.hq-steps').then(function () { return h.point('.hq-steps', { hold: 1800 }); }); } },
				{ say: 'In the app, tap the plus button and scan this square code with your phone camera. This is an example code; yours will be different.', run: function () { return h.point('#hq-qr', { hold: 2400 }); } },
				{ say: 'If you cannot scan it, type this key into the app instead.', run: function () { return h.point('.hq-secret', { hold: 1600 }); } },
				{ say: 'The app now shows a six-digit code for HEUTE HQ. It changes every thirty seconds. Type the code you see here.', run: function () { return h.type('.hq-code-input', '123456', { speed: 140 }); } },
				{ say: 'Click Turn on two-step sign-in.', run: function () { return h.clickStay('.hq-login-card form button[type="submit"]').then(showCodes); } },
				{ say: 'Two-step sign-in is now on. These recovery codes let you in if you lose your phone. Each one works once. Print them or write them down, and keep them somewhere safe.', run: function () { return h.point('.hq-recovery', { hold: 2600 }); } },
				{ say: 'Then click: I have saved them, continue.', run: function () { return h.point(h.text('.ht-codes .hq-btn', 'saved'), { hold: 1500 }); } },
				{ say: 'From now on, after your password, HQ asks for the code from your app. If you get a new phone, ask an admin to reset two-step sign-in, then set it up again.', run: function () { return h.goAs(d.preview.code, d.hq).then(function () { return h.point('.hq-login-card', { hold: 2400 }); }); } }
			] };
		},

		overview: function (d) {
			return { start: d.hq + '#/overview', steps: [
				{ say: 'This is your Overview. It is the first thing you see when you open HEUTE HQ, and it shows your day at a glance.', run: function () { return h.ready('.hq-kpis').then(function () { return h.point('.hq-top-title', { hold: 1300 }); }); } },
				{ say: 'These boxes show today\'s sessions, sessions in the next seven days, new clients, open cases, documents waiting for review, and unread messages. Click any box to open that list.', run: function () { return h.point('.hq-kpis', { hold: 3200 }); } },
				{ say: 'Upcoming sessions lists the next consultations, with the date, the time and whether it is online or at an office. Click one to open the booking.', need: h.section('Upcoming sessions'), run: function () { return h.point(h.section('Upcoming sessions'), { hold: 2200 }); } },
				{ say: 'Client pipeline shows how many clients are at each stage, from new lead to approved. Click a stage to see those clients.', need: h.section('Client pipeline'), run: function () { return h.point(h.section('Client pipeline'), { hold: 2400 }); } },
				{ say: 'Recent activity shows what happened lately: new bookings, notes, stage changes and documents.', need: h.section('Recent activity'), run: function () { return h.point(h.section('Recent activity'), { hold: 2000 }); } },
				{ say: 'In the menu, the numbers next to Documents and Messages tell you how many are waiting for you. They update by themselves.', run: function () { return h.point(NAVI('messages'), { hold: 2000 }); } },
				{ say: 'Let us open the next session.', need: '.hq-session', run: function () { return h.click('.hq-session').then(function () { return h.ready('.hq-grid-detail'); }).then(function () { return h.point('.hq-grid-detail', { hold: 1500 }); }); } }
			] };
		},

		bookings: function (d) {
			var save = function (dd) { return dd.querySelector('.hq-sticky > .hq-btn'); };
			return { start: d.hq + '#/bookings', steps: [
				{ say: 'Bookings lists every consultation booked through the website, with the client, the consultation, online or office, and the status.', run: function () { return h.ready('.hq-table').then(function () { return h.point('.hq-table', { hold: 2200 }); }); } },
				{ say: 'Use these buttons to see today\'s sessions, upcoming ones, past ones, or all of them.', run: function () { return h.point('.hq-chips', { hold: 1800 }); } },
				{ say: 'To find a booking quickly, type a name, email, phone number or booking reference.', run: function () { return h.type('.hq-toolbar .hq-search input', 'Ama').then(function () { return sleep(700); }).then(function () { return h.ready(h.trow('Ama Owusu')); }); } },
				{ say: 'Click the booking to open it.', run: function () { return h.click(h.trow('Ama Owusu')).then(function () { return h.ready('.hq-sticky'); }); } },
				{ say: 'On the left you see the session: what was booked, when, the fee and the booking reference. Below it are the client\'s details and their notes from the booking form.', run: function () { return h.point('.hq-grid-detail > div', { hold: 2600 }); } },
				{ say: 'For an online session, paste the video call link here. The client sees it on their confirmation page and in their emails.', need: '.hq-sticky input[type="url"]', run: function () { return h.type('.hq-sticky input[type="url"]', 'https://meet.google.com/abc-defg-hij', { speed: 35 }); } },
				{ say: 'Staff notes are only for the team. The client never sees them.', run: function () { return h.type('.hq-sticky textarea', 'Ask about her blocked account and health insurance.', { speed: 35 }); } },
				{ say: 'To let the client know, tick Email the client about this update, and add a short message if you like.', run: function () {
					return h.click(h.text('.hq-sticky .hq-check', 'Email the client')).then(function () { return h.type(h.nth('.hq-sticky textarea', 1), 'Here is your video call link for tomorrow. See you then!', { speed: 35 }); });
				} },
				{ say: 'Then click Save changes.', run: function () { return h.click(save).then(toastOk).then(function () { return h.ready('.hq-sticky'); }); } },
				{ say: 'After the session, change the status. Completed when it took place, No-show if the client did not come, or Cancelled. Then click Save changes again.', run: function () { return h.openList('.hq-sticky select').then(function () { return h.pickList(/Completed/); }); } }
			] };
		},

		clients: function (d) {
			var stageSel = '.hq-client-controls select';
			return { start: d.hq + '#/clients', steps: [
				{ say: 'Clients lists everyone who has booked or sent an enquiry. New clients appear here automatically.', run: function () { return h.ready('.hq-table').then(function () { return h.point('.hq-table', { hold: 2200 }); }); } },
				{ say: 'Each client has a stage, so you can see where they are: from new lead, to consultation booked, application in progress, submitted, and finally approved or refused.', run: function () { return h.point(h.nth('.hq-table tbody .hq-stage', 0), { hold: 2400 }); } },
				{ say: 'Search by name, email, phone, service or destination.', run: function () { return h.type('.hq-toolbar .hq-search input', 'Kofi').then(function () { return sleep(700); }).then(function () { return h.ready(h.trow('Kofi Boateng')); }); } },
				{ say: 'Or filter by stage, or show only the clients assigned to you.', run: function () {
					return h.type('.hq-toolbar .hq-search input', '', { clear: true }).then(function () { return h.openList(h.nth('.hq-toolbar-right select', 0)); }).then(function () { return h.pickList(/Application in progress/); }).then(function () { return sleep(600); }).then(function () { return h.ready(h.trow('Ama Owusu')); });
				} },
				{ say: 'Click a client to open their record.', run: function () { return h.click(h.trow('Ama Owusu')).then(function () { return h.ready('.hq-client-head'); }); } },
				{ say: 'At the top you see who they are and how to reach them. Email, Call and WhatsApp open straight from here.', run: function () { return h.point('.hq-client-head', { hold: 2200 }); } },
				{ say: 'When the case moves forward, change the stage. It saves straight away and is added to the timeline.', run: function () { return h.openList(stageSel).then(function () { return h.pickList(/Application submitted/); }).then(toastOk).then(function () { return h.ready('.hq-client-head'); }); } },
				{ say: 'Assigned to shows who is looking after this client. Change it to hand the client to a colleague.', run: function () { return h.point(h.nth('.hq-client-controls select', 1), { hold: 1800 }); } },
				{ say: 'Under Notes and timeline, write down calls, meetings and next steps, so everyone on the team knows what is happening. Click Add note to save it.', run: function () {
					return h.type('.hq-note-box textarea', 'Phoned Ama: visa appointment booked for next month. Remind her to bring the original documents.', { speed: 30 }).then(function () { return h.click(h.text('.hq-note-box .hq-btn', 'Add note')); }).then(toastOk).then(function () { return h.ready('.hq-timeline'); });
				} },
				{ say: 'Everything that happens with this client appears in the timeline: bookings, stage changes, documents and notes, with who did it and when.', run: function () { return h.point('.hq-timeline', { hold: 2400 }); } },
				{ say: 'On the right are the client\'s bookings and their details. Correct a detail and click Save details.', run: function () { return h.point(h.section('Details'), { hold: 2200 }); } }
			] };
		},

		add_client: function (d) {
			var n = d.newClient;
			var fieldIn = function (i) { return h.nth('.hq-modal .hq-form-grid input', i); };
			return { start: d.hq + '#/clients', steps: [
				{ say: 'People who book online are added for you. To add someone who called, walked into the office or wrote on WhatsApp, open Clients and click Add client.', run: function () { return h.ready('.hq-table').then(function () { return h.click(TOPBTN('Add client')); }).then(modalOpen); } },
				{ say: 'Type their full name.', run: function () { return h.type(fieldIn(0), n.name); } },
				{ say: 'Add their email address and phone number. With an email address, they can get access to the client portal.', run: function () { return h.type(fieldIn(1), n.email, { speed: 35 }).then(function () { return h.type(fieldIn(2), n.phone, { speed: 45 }); }); } },
				{ say: 'Their country, what they are interested in, and where they want to go.', run: function () {
					return h.type(fieldIn(3), n.country).then(function () { return h.type(fieldIn(4), n.service); }).then(function () { return h.type(fieldIn(5), n.destination); });
				} },
				{ say: 'Choose the stage, usually New lead, and who will look after them.', run: function () { return h.point(h.nth('.hq-modal select', 0), { hold: 1200 }).then(function () { return h.point(h.nth('.hq-modal select', 1), { hold: 1200 }); }); } },
				{ say: 'Click Add client.', run: function () { return h.click(MODAL_GO).then(modalClosed).then(function () { return h.ready('.hq-client-head'); }); } },
				{ say: 'The new client\'s record opens. Add a first note about your conversation, so the whole team knows the background.', run: function () { return h.type('.hq-note-box textarea', 'Called the office. Wants to study engineering in Germany from next autumn.', { speed: 30 }).then(function () { return h.click(h.text('.hq-note-box .hq-btn', 'Add note')); }).then(toastOk); } },
				{ say: 'To let them upload documents and message you securely, click Send portal invite. They get an email with a link to set their password.', need: '.hq-portal-bar', run: function () { return h.point(h.text('.hq-portal-bar .hq-btn', 'portal invite'), { hold: 2200 }); } }
			] };
		},

		documents: function (d) {
			var amaUrl = d.hq + '#/clients/' + d.samples.ama;
			var DOCS = function (dd) { return dd.querySelector('.hq-vault-grid > .hq-card'); };
			return { start: amaUrl, steps: [
				{ say: 'Clients upload their documents in their secure portal, never by email or WhatsApp. Open a client and scroll to Documents.', run: function () { return h.ready('.hq-vault-grid').then(function () { return h.point(DOCS, { block: 'start', hold: 2000 }); }); } },
				{ say: 'This is the client\'s checklist. Each line is a document you asked for, with its status: Needed, To review, Approved, or Re-upload asked.', run: function () { return h.point('.hq-req', { hold: 2400 }); } },
				{ say: 'Files are encrypted on the server, and are deleted automatically after the case closes, as your privacy settings say.', need: '.hq-retention', run: function () { return h.point('.hq-retention', { hold: 1800 }); } },
				{ say: 'To ask for more documents, click Request documents.', run: function () { return h.click(h.text('.hq-vault-grid .hq-btn', 'Request documents')).then(modalOpen); } },
				{ say: 'Tap the documents you need. Common ones are ready to pick.', run: function () { return h.click(h.nth('.hq-tpl:not(.is-have)', 0)).then(function () { return h.click(h.nth('.hq-tpl:not(.is-have)', 1)); }); } },
				{ say: 'Need something else? Type it here. You can also add instructions, for example: colour scan, all pages.', run: function () {
					return h.type(h.nth('.hq-modal input', 0), 'Health insurance certificate').then(function () { return h.type('.hq-modal textarea', 'Colour scan, all pages.', { speed: 35 }); });
				} },
				{ say: 'Click Add to checklist. The documents appear in the client\'s portal straight away.', run: function () { return h.click(MODAL_GO).then(modalClosed).then(function () { return h.ready('.hq-vault-grid'); }); } },
				{ say: 'Click Email checklist to send the client one email listing everything still needed, with a button to upload.', need: h.text('.hq-vault-grid .hq-btn', 'Email checklist'), run: function () { return h.click(h.text('.hq-vault-grid .hq-btn', 'Email checklist')).then(toastOk); } },
				{ say: 'When the client uploads a file, it shows To review. Click View to open it and check it carefully.', need: '.hq-req-review', run: function () { return h.point(h.text('.hq-req-review .hq-btn', 'View'), { hold: 2000 }); } },
				{ say: 'If it is fine, click Approve.', need: '.hq-req-review', run: function () { return h.click(h.text('.hq-req-review .hq-btn', 'Approve')).then(toastOk).then(function () { return h.ready('.hq-vault-grid'); }); } },
				{ say: 'You can also upload a file for the client, for example a document they handed in at the office.', run: function () { return h.point(h.text('.hq-vault-grid .hq-btn', 'Upload for client'), { hold: 1800 }); } },
				{ say: 'To see every file waiting for review, from all clients, open Documents in the menu.', run: function () { return nav('documents', '.hq-queue'); } },
				{ say: 'If a file is blurry or wrong, click Reject.', run: function () { return h.click(h.text('.hq-queue .hq-btn', 'Reject')).then(modalOpen); } },
				{ say: 'Say what needs fixing, and click Send to client. They get an email and can upload a new file in their portal.', run: function () {
					return h.type('.hq-modal textarea', 'The photo is blurry. Please upload a clear scan of the whole page.', { speed: 30 }).then(function () { return h.click(MODAL_GO); }).then(modalClosed).then(toastOk);
				} },
				{ say: 'Use these buttons to see files to review, files you asked to be uploaded again, and approved files.', run: function () { return h.point('.hq-chips', { hold: 2000 }); } }
			] };
		},

		messages: function (d) {
			return { start: d.hq + '#/messages', steps: [
				{ say: 'Clients can message the team from their portal. All conversations are in Messages. Unread ones are in bold, with a number.', run: function () { return h.ready('.hq-inbox-row').then(function () { return h.point('.hq-view .hq-card', { hold: 2400 }); }); } },
				{ say: 'Click a conversation to open it.', run: function () { return h.click(h.text('.hq-inbox-row', 'Kwabena Mensah')).then(function () { return h.ready('.hq-thread .hq-msg'); }); } },
				{ say: 'The conversation opens on the client\'s record. Their messages are on the left, the team\'s on the right.', run: function () { return h.point('.hq-msgs-card', { hold: 2400 }); } },
				{ say: 'Type your reply and click Send message. The client gets an email and can answer in their portal.', run: function () {
					return h.type('.hq-compose textarea', 'Yes, please bring the originals with you. We will scan them at the office.', { speed: 30 }).then(function () { return h.click(h.text('.hq-compose .hq-btn', 'Send message')); }).then(toastOk);
				} },
				{ say: 'You do not need to refresh the page. When a client writes to you while HQ is open, you hear a soft chime, and a card appears in the top right corner.', run: function () {
					return post('act', { do: 'client_message', client: 'ama', text: 'Hello! I have just uploaded my bank statement. Please let me know if anything else is needed.' }).then(function () { return h.go(d.hq + '#/overview'); }).then(function () { return h.ready('.hq-kpis'); })
						.then(function () { pokeLive(); return h.until(function (dd) { return dd.querySelector('.hc-live-card'); }, 20000); }).then(function () { chime(); return h.point('.hc-live-card', { hold: 1800 }); });
				} },
				{ say: 'If several messages arrive, they are grouped, at most three cards are shown, and Clear all closes them in one go. Click a card to open the conversation.', run: function () { return h.click('.hc-live-card').then(function () { return h.ready('.hq-thread .hq-msg'); }); } },
				{ say: 'If you already have that client\'s conversation open, the new message simply appears in it.', run: function () { return h.point('.hq-thread', { hold: 2000 }); } },
				{ say: 'Clients also get an email whenever you reply, so they never miss a message.', run: function () { return h.point(NAVI('messages'), { hold: 1600 }); } }
			] };
		},

		help: function (d) {
			return { start: d.hq + '#/overview', steps: [
				{ say: 'Need a reminder of how something works? Open Help and tutorials in the menu.', run: function () { return h.ready('.hq-kpis').then(function () { return nav('tutorials', '.ht-page'); }); } },
				{ say: 'Here are short videos like this one. Click any video to watch it. Admins also see videos about settings, the team and the website.', run: function () { return h.point('.ht-page', { block: 'start', hold: 2400 }); } },
				{ say: 'If something does not work as expected, contact your website developer. The details are at the bottom of this page.', need: '.ht-contact', run: function () { return h.point('.ht-contact', { hold: 2000 }); } },
				{ say: 'And remember to sign out when you are done, especially on a shared computer.', run: function () { return h.point('.hq-me', { hold: 2000 }); } }
			] };
		},

		/* ================= ADMINS ================= */

		admin_tour: function (d) {
			return { start: d.hq + '#/overview', steps: [
				{ say: 'As an admin, you see everything staff see, plus a few extra things. On the Overview, the first box shows this month\'s revenue from paid consultations.', run: function () { return h.ready('.hq-kpis').then(function () { return h.point('.hq-kpi-accent', { hold: 2200 }); }); } },
				{ say: 'Further down, the chart shows paid bookings for the last six months. Hover over a bar to see the revenue.', need: h.section('Paid bookings'), run: function () { return h.point(h.section('Paid bookings'), { hold: 2400 }); } },
				{ say: 'The menu has admin sections. Consultations is what clients can book and the fees. Team is who can use HEUTE HQ. Settings has opening hours and booking rules.', run: function () { return h.point(NAVI('types'), { hold: 1000 }).then(function () { return h.point(NAVI('team'), { hold: 900 }); }).then(function () { return h.point(NAVI('settings'), { hold: 1200 }); }); } },
				{ say: 'And Website is where you update the content of the website itself.', run: function () { return h.click('.hq-nav-group-btn').then(function () { return h.point('.hq-nav-group', { hold: 2000 }); }); } },
				{ say: 'In Bookings, admins also see the fee of each booking, and can open its payment.', run: function () { return nav('bookings', '.hq-table').then(function () { return h.point('.hq-table thead', { hold: 2000 }); }); } },
				{ say: 'Only admins can delete clients and files. Staff can do everything else with clients, bookings, documents and messages.', run: function () { return nav('clients', '.hq-table').then(function () { return h.point('.hq-table', { hold: 1800 }); }); } }
			] };
		},

		consultations: function (d) {
			var input = function (i) { return h.nth('.hq-modal input', i); };
			return { start: d.hq + '#/types', steps: [
				{ say: 'Consultations are what clients can book on the website. Each card shows the name, the fee, the length and where it can take place.', run: function () { return h.ready('.hq-type-grid').then(function () { return h.point('.hq-type-grid', { hold: 2400 }); }); } },
				{ say: 'Click a consultation to change it.', run: function () { return h.click('.hq-type').then(modalOpen); } },
				{ say: 'Change the name and the short description that clients read on the booking page.', run: function () { return h.point(input(0), { hold: 1200 }).then(function () { return h.point('.hq-modal textarea', { hold: 1200 }); }); } },
				{ say: 'Set how long the session takes and the fee. A fee of zero means it is free, and clients skip the payment step.', run: function () { return h.point('.hq-form-grid-3', { hold: 2400 }); } },
				{ say: 'Choose where it can take place: online, at the Kumasi office, or at the Hamburg office.', run: function () { return h.point('.hq-modal .hq-check-row', { hold: 2000 }); } },
				{ say: 'Untick Show on the website to hide it without deleting it. Click Save to update the website straight away. We will cancel here.', run: function () { return h.point(h.text('.hq-modal .hq-check', 'Show on the website'), { hold: 1600 }).then(function () { return h.click(MODAL_CANCEL); }).then(modalClosed); } },
				{ say: 'To offer something new, click Add consultation, and fill in the same details.', run: function () {
					return h.click(TOPBTN('Add consultation')).then(modalOpen).then(function () { return h.type(input(0), 'Visa Interview Preparation'); }).then(function () { return h.type('.hq-modal textarea', 'Practise your visa interview with an expert.', { speed: 35 }); });
				} },
				{ say: 'When you click Save, clients can book it on the website.', run: function () { return h.point(MODAL_GO, { hold: 1600 }).then(function () { return h.click(MODAL_CANCEL); }).then(modalClosed); } }
			] };
		},

		team: function (d) {
			return { start: d.hq + '#/team', steps: [
				{ say: 'Team lists everyone who can sign in to HEUTE HQ. There are two roles.', run: function () { return h.ready('.hq-roles-info').then(function () { return h.point('.hq-roles-info', { hold: 1200 }); }); } },
				{ say: 'Admins can do everything, including revenue, fees, settings and the team. Staff work with all clients, bookings, documents and messages, but do not see revenue or settings.', run: function () { return h.point('.hq-roles-info', { hold: 3200 }); } },
				{ say: 'To change someone\'s role, choose Admin or Staff here. It changes straight away.', need: '.hq-table tbody select', run: function () { return h.point('.hq-table tbody select', { hold: 1800 }); } },
				{ say: 'This column shows who has two-step sign-in. If someone loses their phone, click Reset, and they set it up again the next time they sign in.', run: function () { return h.point(h.text('.hq-table tbody .hq-btn', 'Reset'), { hold: 2200 }); } },
				{ say: 'When someone leaves, click Remove access. They can no longer sign in, and their clients and notes stay.', run: function () { return h.point(h.text('.hq-table tbody .hq-btn', 'Remove access'), { hold: 2000 }); } },
				{ say: 'To add a colleague, click Add team member.', run: function () { return h.click(TOPBTN('Add team member')).then(modalOpen); } },
				{ say: 'Type their name and work email, and choose their role.', run: function () {
					return h.type(h.nth('.hq-modal input', 0), 'Kojo Appiah').then(function () { return h.type(h.nth('.hq-modal input', 1), 'kojo@heuteconsultancy.com', { speed: 35 }); }).then(function () { return h.point('.hq-modal select', { hold: 1200 }); });
				} },
				{ say: 'Click Send invite. They get an email with a link to choose their password. We will cancel here.', run: function () { return h.point(MODAL_GO, { hold: 1600 }).then(function () { return h.click(MODAL_CANCEL); }).then(modalClosed); } },
				{ say: 'Tip: in Settings you can require two-step sign-in for everyone on the team.', run: function () { return h.point(NAVI('settings'), { hold: 1600 }); } }
			] };
		},

		settings: function (d) {
			return { start: d.hq + '#/settings', steps: [
				{ say: 'Settings controls how clients can book. First, the formats and opening hours: online, the Kumasi office and the Hamburg office.', run: function () { return h.ready('.hq-loc-grid').then(function () { return h.point('.hq-loc-grid', { block: 'start', hold: 2200 }); }); } },
				{ say: 'Switch Offer off to stop bookings for one place. Change the name clients see, the time zone, and how many sessions can run at the same time.', run: function () { return h.point(h.nth('.hq-loc-grid .hq-card', 0), { block: 'start', hold: 2600 }); } },
				{ say: 'Set the opening hours for each day, for example nine to five. You can add a lunch break with a comma. Leave a day empty when you are closed.', run: function () { return h.point(h.nth('.hq-hours', 0), { hold: 2600 }); } },
				{ say: 'Booking rules: how often sessions can start, the break between sessions, how much notice you need, and how far ahead clients can book.', run: function () { return h.point(h.nth('.hq-view > .hq-card', 0), { hold: 2600 }); } },
				{ say: 'Under Closed dates, add public holidays and days off, one date per line. Nobody can book on those days.', run: function () { return h.point(h.text('.hq-field', 'Closed dates'), { hold: 2000 }); } },
				{ say: 'Choose who gets an email for each new booking.', run: function () { return h.point(h.text('.hq-field', 'new booking alerts'), { hold: 1800 }); } },
				{ say: 'Client self-service sets the reminder email before a session, and whether clients can move or cancel bookings in their portal.', run: function () { return h.point(h.nth('.hq-view > .hq-card', 2), { hold: 2400 }); } },
				{ say: 'Documents and privacy sets when client documents are deleted automatically, to protect their privacy.', run: function () { return h.point(h.nth('.hq-view > .hq-card', 3), { hold: 2200 }); } },
				{ say: 'Under Security, you can require two-step sign-in for everyone on the team.', run: function () { return h.point(h.nth('.hq-view > .hq-card', 5), { hold: 2000 }); } },
				{ say: 'When you have made changes, click Save settings at the bottom.', run: function () { return h.point('.hq-savebar .hq-btn', { hold: 1800 }); } }
			] };
		},

		website: function (d) {
			return { start: d.hq + '#/overview', steps: [
				{ say: 'You can update the website from HEUTE HQ, without WordPress. Click Website in the menu.', run: function () { return h.ready('.hq-kpis').then(function () { return h.click('.hq-nav-group-btn'); }).then(function () { return sleep(400); }); } },
				{ say: 'Here are the parts of the website you can edit: destinations, regions, services, travel packages, articles and guides, frequently asked questions, team members, testimonials and jobs.', run: function () { return h.point('.hq-nav-sub', { hold: 3200 }); } },
				{ say: 'Let us open Destinations.', run: function () { return h.click('.hq-nav-subitem[data-key="web/heute_destination"]').then(function () { return h.ready('.hq-clist, .hq-empty'); }); } },
				{ say: 'Each line is one destination guide on the website, with its status. Published means visitors can see it.', need: '.hq-clist', run: function () { return h.point('.hq-clist', { hold: 2400 }); } },
				{ say: 'Click one to edit it.', need: '.hq-crow', run: function () { return h.click('.hq-crow').then(function () { return h.ready('.hq-title-input'); }); } },
				{ say: 'Change the title and the text. Use these buttons for bold text, headings, lists and links.', run: function () { return h.point('.hq-title-input', { hold: 1000 }).then(function () { return h.point('.hq-rte-bar', { hold: 1800 }); }); } },
				{ say: 'Further down are the details for this type of page, like facts and figures.', need: h.section('details'), run: function () { return h.point(h.section('details'), { hold: 2000 }); } },
				{ say: 'On the right, choose the picture, and whether it is published, a draft, or hidden.', run: function () { return h.point('.hq-side-col', { hold: 2400 }); } },
				{ say: 'Click Save changes, and the website updates straight away. View on website opens the page, so you can check it.', run: function () { return h.point('.hq-side-col .hq-sticky', { hold: 2400 }); } },
				{ say: 'To add a new one, go back and click Add destination. Save it as a Draft while you work on it, and Publish when it is ready.', run: function () { return h.click('.hq-back').then(function () { return h.ready('.hq-clist, .hq-empty'); }).then(function () { return h.point(h.nth('.hq-top-actions .hq-btn', -1), { hold: 2200 }); }); } }
			] };
		}
	};

	/* ------------------------------------------------------------ Recorder */
	var recorder = null, chunks = [], stream = null;

	function pickMime() {
		var types = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
		for (var i = 0; i < types.length; i++) {
			if (window.MediaRecorder && MediaRecorder.isTypeSupported(types[i])) { return types[i]; }
		}
		return '';
	}

	function capture() {
		return navigator.mediaDevices.getDisplayMedia({
			video: { displaySurface: 'browser', frameRate: 30, width: { ideal: 1920 }, height: { ideal: 1080 } },
			audio: { suppressLocalAudioPlayback: false, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
			preferCurrentTab: true,
			selfBrowserSurface: 'include',
			surfaceSwitching: 'exclude',
			systemAudio: 'exclude'
		});
	}

	function onKey(e) {
		if (e.key === 'Escape' && stage.classList.contains('is-on')) { e.preventDefault(); cancel(); }
	}
	document.addEventListener('keydown', onKey, true);

	function cancel() {
		if (aborted) { return; }
		aborted = true;
		stopAudio();
	}

	/* The recording browser carries a cookie, so HQ shows the staff view and only sample clients to it. */
	function setCookie(token) {
		document.cookie = C.cookie + '=' + (token || '') + '; path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '') + (token ? '' : '; max-age=0');
	}

	/* The new-message chime (same notes as HEUTE HQ), played here so it is heard in the video. */
	var actx = null;
	function chime() {
		try {
			if (!actx || actx.state !== 'running') { return; }
			[[880, 0], [1320, 0.13]].forEach(function (n) {
				var o = actx.createOscillator(), g = actx.createGain(), at = actx.currentTime + n[1];
				o.type = 'sine'; o.frequency.value = n[0];
				g.gain.setValueAtTime(0.0001, at);
				g.gain.exponentialRampToValueAtTime(0.18, at + 0.02);
				g.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
				o.connect(g); g.connect(actx.destination); o.start(at); o.stop(at + 0.65);
			});
		} catch (e) { /* ignore */ }
	}

	function closeStage() {
		setCookie('');
		stage.classList.remove('is-on');
		document.documentElement.classList.remove('ymlk-lock');
		setCaption('');
		h.unhighlight();
		frame.src = 'about:blank';
		if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
	}

	function cleanup() { setCookie(''); return post('cleanup').catch(function () { /* ignore */ }); }

	function start(key) {
		var t = C.tutorials[key];
		aborted = false;
		showPanel('Preparing: ' + t.title, '<p>Creating the sample clients…</p>');
		var data, plan;
		post('prepare', { tutorial: key })
			.then(function (res) {
				data = res;
				h._data = res;
				plan = TUTORIALS[key](data);
				if (!C.hasVoice) { return; }
				var lines = plan.steps.map(function (s) { return s.say; }).filter(Boolean);
				var i = 0;
				return lines.reduce(function (p, line) {
					return p.then(function () {
						i++;
						showPanel('Preparing: ' + t.title, '<p>Generating narration ' + i + ' of ' + lines.length + '…</p>');
						if (clips[line]) { return; }
						return post('tts', { text: line }).then(function (r) {
							clips[line] = r.url;
							var a = new Audio(); a.preload = 'auto'; a.src = r.url;
						});
					});
				}, Promise.resolve());
			})
			.then(function () {
				showPanel('Ready to record',
					'<p><strong>' + esc(t.title) + '</strong></p>' +
					'<ol><li>Click <strong>Record now</strong>.</li><li>Chrome asks what to share: choose <strong>This tab</strong> and keep <strong>Also share tab audio</strong> switched on.</li><li>Sit back. Don\'t click or scroll until it finishes. Press <kbd>Esc</kbd> to cancel.</li></ol>' +
					(C.hasVoice ? '' : '<p class="ymlk-warn">No OpenAI key is saved, so this video will have captions but no voice.</p>'),
					[
						{ label: 'Record now', primary: true, onClick: function () { record(key, data, plan); } },
						{ label: 'Test run (no recording)', onClick: function () { record(key, data, plan, true); } },
						{ label: 'Cancel', onClick: function () { hidePanel(); cleanup(); } }
					]);
				// Shown on the panel so the recording person knows what the video will show.
				var b = panel.querySelector('.ymlk-panel-body');
				if (b) { b.insertAdjacentHTML('beforeend', '<p class="description">HEUTE HQ will show ' + (data.view === 'staff' ? 'the <strong>staff</strong> view' : 'the <strong>admin</strong> view') + ' with sample clients only. Your name appears as “' + esc(data.persona) + '”.</p>'); }
			})
			.catch(function (e) {
				cleanup();
				showPanel('Could not prepare the tutorial', '<p>' + esc(e.message) + '</p>', [{ label: 'Close', onClick: hidePanel }]);
			});
	}

	function record(key, data, plan, dry) {
		var t = C.tutorials[key];
		var mime = pickMime();
		aborted = false;
		try { var AC = window.AudioContext || window.webkitAudioContext; if (AC && !actx) { actx = new AC(); } if (actx && actx.state === 'suspended') { actx.resume(); } } catch (e0) { /* ignore */ }
		setCookie(data.token);
		if (!dry && (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !mime)) {
			showPanel('Browser not supported', '<p>Please use Chrome or Edge on a computer.</p>', [{ label: 'Close', onClick: function () { hidePanel(); cleanup(); } }]);
			return;
		}
		(dry ? Promise.resolve(null) : capture()).then(function (s) {
			stream = s;
			if (dry) {
				hidePanel();
				document.documentElement.classList.add('ymlk-lock');
				stage.classList.add('is-on');
				return h.go(plan.start, plan.addr);
			}
			var vt = s.getVideoTracks()[0];
			var settings = vt.getSettings ? vt.getSettings() : {};
			if (settings.displaySurface && settings.displaySurface !== 'browser') {
				throw new Error('Please choose "This tab" (not a window or the entire screen) and try again.');
			}
			if (C.hasVoice && !s.getAudioTracks().length) {
				throw new Error('Tab audio was not shared, so the narration would be silent. Try again and keep "Also share tab audio" switched on.');
			}
			vt.addEventListener('ended', cancel);
			hidePanel();
			document.documentElement.classList.add('ymlk-lock');
			stage.classList.add('is-on');
			cursor.style.transform = 'translate(' + (wrap.clientWidth * 0.6) + 'px,' + (wrap.clientHeight * 0.45) + 'px)';
			return h.go(plan.start, plan.addr);
		}).then(function () {
			if (plan.addr) { h.addr(plan.addr); }
			if (stream && window.CropTarget && stream.getVideoTracks()[0].cropTo) {
				return CropTarget.fromElement(stage).then(function (ct) { return stream.getVideoTracks()[0].cropTo(ct); }).catch(function () { /* optional */ });
			}
		}).then(function () {
			chunks = [];
			if (dry) { recorder = null; return sleep(300); }
			recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2500000, audioBitsPerSecond: 128000 });
			recorder.ondataavailable = function (e) { if (e.data && e.data.size) { chunks.push(e.data); } };
			recorder.start(1000);
			return sleep(700);
		}).then(function () {
			return plan.steps.reduce(function (p, step) {
				return p.then(function () {
					if (aborted) { return; }
					if (step.need && !h.visible(step.need)) { return; } // box hidden on this site: skip the step
					setCaption(step.say);
					return Promise.all([speak(step.say), step.run ? step.run() : null]).then(function () { return sleep(step.pause || 450); });
				});
			}, Promise.resolve());
		}).then(function () {
			setCaption('');
			h.unhighlight();
			return sleep(aborted ? 0 : 900);
		}).then(function () {
			return new Promise(function (resolve) {
				if (!recorder || recorder.state === 'inactive') { return resolve(); }
				recorder.onstop = resolve;
				recorder.stop();
			});
		}).then(function () {
			closeStage();
			if (dry) {
				cleanup();
				showPanel(aborted ? 'Test run cancelled' : 'Test run finished', '<p>Nothing was recorded, and the sample clients have been removed.</p>', [{ label: 'Close', onClick: hidePanel }]);
				return;
			}
			if (aborted) {
				cleanup();
				showPanel('Recording cancelled', '<p>Nothing was saved, and the sample clients have been removed.</p>', [{ label: 'Close', onClick: hidePanel }]);
				return;
			}
			var type = mime.split(';')[0];
			var blob = new Blob(chunks, { type: type });
			return saveVideo(blob, type, key).then(function (res) {
				return cleanup().then(function () {
					showPanel(t.title,
						'<video src="' + esc(res.url) + '" controls autoplay class="ymlk-preview"></video>' +
						(type.indexOf('mp4') === -1 ? '<p class="ymlk-warn">This browser saved the video as WebM instead of MP4. Update Chrome to get MP4 files.</p>' : ''),
						[
							{ label: 'Download', primary: true, href: res.url, download: true },
							{ label: 'Done', onClick: function () { window.location.reload(); } }
						]);
				});
			});
		}).catch(function (e) {
			aborted = true;
			try { if (recorder && recorder.state !== 'inactive') { recorder.stop(); } } catch (x) { /* ignore */ }
			closeStage();
			cleanup();
			if (e && e.name === 'NotAllowedError') {
				showPanel('Recording not started', '<p>Sharing was cancelled. Click Start Recording to try again.</p>', [{ label: 'Close', onClick: hidePanel }]);
				return;
			}
			showPanel('Something went wrong', '<p>' + esc(e && e.message ? e.message : e) + '</p><p>The sample clients have been removed. You can try again.</p>', [{ label: 'Close', onClick: hidePanel }]);
		});
	}

	/* ------------------------------------------------- Saving the video */
	// The video is sent in 5 MB pieces with a progress bar. A piece that fails is retried, and if saving
	// still fails the recording is never lost: you can try again or download it to your computer.
	function sendPiece(uploadId, index, piece, tries) {
		var fd = new FormData();
		fd.append('uploadId', uploadId);
		fd.append('index', index);
		fd.append('chunk', piece, 'piece.bin');
		var ctrl = window.AbortController ? new AbortController() : null;
		var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 120000) : null;
		return api('upload/chunk', { method: 'POST', body: fd, signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
			clearTimeout(timer); return r;
		}, function (err) {
			clearTimeout(timer);
			if (tries >= 4) { throw new Error('The connection dropped while uploading (' + (err && err.message ? err.message : 'network error') + ').'); }
			return sleep(1500 * (tries + 1)).then(function () { return sendPiece(uploadId, index, piece, tries + 1); });
		});
	}
	function saveVideo(blob, type, key) {
		var ext = type.indexOf('mp4') !== -1 ? 'mp4' : 'webm';
		var size = 5 * 1024 * 1024, total = Math.max(1, Math.ceil(blob.size / size));
		var uploadId = (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).replace(/[^a-z0-9]/g, '');
		var mb = (blob.size / 1048576).toFixed(1);
		function progress(done) {
			var pct = Math.round(done / total * 100);
			showPanel('Saving video…', '<p>Uploading the recording (' + mb + ' MB). Please keep this page open.</p><div class="ymlk-progress"><span style="width:' + pct + '%"></span></div><p class="ymlk-progress-label">' + pct + '%</p>');
		}
		progress(0);
		var chain = Promise.resolve();
		for (var i = 0; i < total; i++) {
			(function (n) {
				chain = chain.then(function () {
					return sendPiece(uploadId, n, blob.slice(n * size, Math.min(blob.size, (n + 1) * size), type), 0).then(function () { progress(n + 1); });
				});
			})(i);
		}
		return chain.then(function () {
			showPanel('Saving video…', '<p>Almost done: adding the video to your Media Library.</p><div class="ymlk-progress"><span style="width:100%"></span></div>');
			return post('upload/finish', { uploadId: uploadId, total: total, tutorial: key, ext: ext });
		}).catch(function (e) {
			// Keep the recording: offer to retry, or to download it so nothing is lost.
			return new Promise(function (resolve, reject) {
				var local = URL.createObjectURL(blob);
				showPanel('The video could not be saved', '<p>' + esc(e && e.message ? e.message : e) + '</p><p>Your recording is not lost. Try again, or download it to your computer and upload it to the Media Library yourself.</p>', [
					{ label: 'Try again', primary: true, onClick: function () { saveVideo(blob, type, key).then(resolve, reject); } },
					{ label: 'Download to my computer', href: local, download: 'heute-tutorial-' + key.replace(/_/g, '-') + '.' + ext },
					{ label: 'Close', onClick: function () { cleanup(); hidePanel(); } }
				]);
			});
		});
	}

	/* ---------------------------------------------------------------- Wiring */
	document.addEventListener('click', function (e) {
		var b = e.target.closest('.ymlk-tr-start');
		if (b) { e.preventDefault(); start(b.getAttribute('data-key')); return; }
		var del = e.target.closest('.ymlk-tr-del');
		if (del && window.confirm('Delete this video permanently?')) {
			api('video/' + del.getAttribute('data-id'), { method: 'DELETE' }).then(function () {
				var box = del.closest('.ymlk-tr-video');
				if (box) { box.remove(); }
			}).catch(function (err) { window.alert(err.message); });
		}
	});
})();
