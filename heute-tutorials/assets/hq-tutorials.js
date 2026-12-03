/* HEUTE HQ – Help & tutorials page (HEUTE Tutorials plugin) */
(window.HQ_EXTENSIONS = window.HQ_EXTENSIONS || []).push(function (K) {
	'use strict';
	var CFG = window.HEUTE_TUT || {};
	if (!CFG.rest) return {};
	var h = K.h;
	var ICON = '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-2 14.5v-9l6 4.5z"/></svg>';
	var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';

	var css = document.createElement('style');
	css.textContent = '.ht-page{max-width:1180px}'
		+ '.ht-intro{display:flex;gap:16px;align-items:center;background:linear-gradient(135deg,var(--navy) 0%,var(--navy-d) 100%);color:#d7dee5;border:0}'
		+ '.ht-intro .hq-ico{width:44px;height:44px;flex:0 0 44px;border-radius:50%;background:rgba(233,199,123,.14);color:var(--gold-l);display:flex;align-items:center;justify-content:center;padding:10px}'
		+ '.ht-intro strong{display:block;color:#fff;font-family:"Bricolage Grotesque",Inter,sans-serif;font-size:17px;margin-bottom:2px}.ht-intro p{margin:0;font-size:13.5px}'
		+ '.ht-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:18px;margin-bottom:26px}'
		+ '.ht-card{display:flex;flex-direction:column;text-align:left;padding:0;overflow:hidden;cursor:pointer;font:inherit;color:inherit;transition:transform .15s,box-shadow .15s;margin:0}'
		+ '.ht-card:hover{transform:translateY(-2px);box-shadow:0 16px 34px -18px rgba(20,43,64,.45)}'
		+ '.ht-thumb{position:relative;aspect-ratio:16/9;background:var(--navy-d);overflow:hidden}'
		+ '.ht-thumb video{width:100%;height:100%;object-fit:cover;display:block;opacity:.92;pointer-events:none}'
		+ '.ht-play{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(184,154,90,.95);color:var(--navy);display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,.35);transition:transform .15s}'
		+ '.ht-play svg{width:24px;height:24px;fill:currentColor;margin-left:3px}.ht-card:hover .ht-play{transform:scale(1.08)}'
		+ '.ht-body{padding:14px 16px 16px}.ht-body strong{display:block;color:var(--navy);font-size:14.5px;line-height:1.35;margin-bottom:4px}.ht-body p{margin:0;color:var(--muted);font-size:13px;line-height:1.45}'
		+ '.ht-tag{display:inline-block;margin-top:10px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--gold-d)}'
		+ '.ht-player video{width:100%;display:block;border-radius:12px;background:#000;max-height:72vh}.ht-player p{margin:12px 0 0;color:var(--muted)}'
		+ '.ht-contact{display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap}.ht-contact p{margin:4px 0 0;color:var(--muted)}'
		+ '.hq-modal.ht-modal{width:min(1040px,96vw);max-width:none}';
	document.head.appendChild(css);

	// Keep "Help & tutorials" at the bottom of the menu.
	setTimeout(function () {
		var a = document.querySelector('.hq-nav-item[data-key="tutorials"]');
		if (a && a.parentNode) a.parentNode.appendChild(a);
	}, 0);

	function play(v) {
		var vid = h('video', { src: v.url, controls: true, autoplay: true, playsinline: true });
		K.modal(v.title, h('div', { class: 'ht-player' }, [vid, h('p', { text: v.desc })]));
		var m = document.querySelector('.hq-modal'); if (m) m.classList.add('ht-modal');
	}

	function card(v) {
		return h('button', { type: 'button', class: 'hq-card ht-card', onclick: function () { play(v); } }, [
			h('div', { class: 'ht-thumb' }, [h('video', { src: v.url + '#t=2', preload: 'metadata', muted: true, playsinline: true }), h('span', { class: 'ht-play', html: PLAY })]),
			h('div', { class: 'ht-body' }, [h('strong', { text: v.title }), h('p', { text: v.desc }), v.who === 'admin' ? h('span', { class: 'ht-tag', text: 'Admins' }) : null])
		]);
	}

	function vTutorials() {
		K.setTop('Help & tutorials', 'Short videos showing how to use HEUTE HQ');
		var V = K.clear(K.view());
		V.appendChild(K.loading());
		fetch(CFG.rest + 'videos', { credentials: 'same-origin', headers: { 'X-WP-Nonce': K.CFG.nonce } })
			.then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.message || 'Could not load the videos.'); return d; }); })
			.then(function (d) {
				K.clear(V);
				var page = h('div', { class: 'ht-page' });
				page.appendChild(h('section', { class: 'hq-card ht-intro' }, [h('span', { class: 'hq-ico', html: ICON }), h('div', {}, [h('strong', { text: 'Learn HEUTE HQ in a few minutes' }), h('p', { text: 'Click a video to watch it. Each one shows a real task, step by step, with sample clients.' })])]));
				var all = d.items.filter(function (v) { return v.who !== 'admin'; });
				var adm = d.items.filter(function (v) { return v.who === 'admin'; });
				if (!d.items.length) page.appendChild(h('div', { class: 'hq-card' }, [K.empty('No videos yet. They will appear here as soon as they are ready.')]));
				if (all.length) {
					page.appendChild(h('h2', { class: 'hq-section-title', text: 'Everyday tasks' }));
					var g = h('div', { class: 'ht-grid' }); all.forEach(function (v) { g.appendChild(card(v)); }); page.appendChild(g);
				}
				if (d.manage && adm.length) {
					page.appendChild(h('h2', { class: 'hq-section-title', text: 'For admins' }));
					var g2 = h('div', { class: 'ht-grid' }); adm.forEach(function (v) { g2.appendChild(card(v)); }); page.appendChild(g2);
				}
				page.appendChild(h('section', { class: 'hq-card ht-contact' }, [
					h('div', {}, [h('strong', { text: 'Still stuck or found a problem?' }), h('p', { text: 'Contact your website developer, ' + d.contact.name + '.' })]),
					h('a', { class: 'hq-btn hq-btn-ghost', href: d.contact.url, target: '_blank', rel: 'noopener', text: 'Contact ' + d.contact.name })
				]));
				V.appendChild(page);
			}).catch(K.fail);
	}

	return {
		nav: [['tutorials', 'Help & tutorials', ICON]],
		routes: { tutorials: vTutorials }
	};
});
