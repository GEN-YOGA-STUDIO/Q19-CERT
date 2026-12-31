/**
 * comunidad.js — Sistema integral de Comunidad GEN Yoga
 * - Admin: redactor sencillo para Yanira / admins con:
 *     1) Publicación en la pestaña Comunidad (visible para todos los alumnos)
 *     2) Opción Pop-up único al entrar en web/app con editor visual básico (letra, tamaño, colores, texto) y logo GEN Yoga
 *     3) Opción Envío por correo con plantilla editable, filtro automático de correos reales (excluye móvil/mostrador)
 *        y selector individual de destinatarios
 *     4) Botón grande PUBLICAR con doble confirmación obligatoria anti-errores
 * - Alumno (web profile.html y app móvil index.html):
 *     1) Pestaña Comunidad con el muro de avisos y comunicados del centro
 *     2) Pop-up sobrio con logo GEN Yoga mostrado UNA sola vez por usuario al entrar (después del RGPD)
 */
(function () {
  'use strict';

  const THEMES = {
    marfil_oliva: {
      id: 'marfil_oliva',
      label: 'Marfil & Oliva',
      bgColor: '#FAF7F2',
      accentColor: '#6F6A44',
      textColor: '#3C2A21',
    },
    crema_terracota: {
      id: 'crema_terracota',
      label: 'Crema & Terracota',
      bgColor: '#FFF9F4',
      accentColor: '#AB593D',
      textColor: '#3C2A21',
    },
    blanco_cacao: {
      id: 'blanco_cacao',
      label: 'Blanco & Cacao',
      bgColor: '#FFFFFF',
      accentColor: '#4E342E',
      textColor: '#26160C',
    },
    arena_suave: {
      id: 'arena_suave',
      label: 'Arena Suave',
      bgColor: '#F5EFE6',
      accentColor: '#8C7A5B',
      textColor: '#35261D',
    },
  };

  const FONT_STACKS = {
    serif: "Georgia, 'Times New Roman', serif",
    sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    editorial: "'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif",
  };

  const SIZE_MAP = {
    sm: { title: '19px', body: '13.5px', line: '1.6' },
    md: { title: '22px', body: '15px', line: '1.68' },
    lg: { title: '26px', body: '17px', line: '1.72' },
  };

  const DEFAULT_POPUP_TPL = {
    font: 'serif',
    size: 'md',
    theme: 'marfil_oliva',
    bgColor: '#FAF7F2',
    accentColor: '#6F6A44',
    textColor: '#3C2A21',
    buttonText: 'Entendido',
    showLogo: true,
  };

  const DEFAULT_EMAIL_TPL = {
    font: 'serif',
    size: 'md',
    theme: 'marfil_oliva',
    bgColor: '#FAF7F2',
    accentColor: '#6F6A44',
    textColor: '#3C2A21',
    headerSubtitle: 'Centro de Yoga & Salud Integrativa · Albacete',
    buttonText: 'Abrir mi área de cliente',
    buttonUrl: 'https://gen-yoga-studio.github.io/GEN-YOGA-CERT/profile.html',
    footerNote: 'Recibes este comunicado como miembro de la comunidad de GEN Yoga.',
    showLogo: true,
  };

  const state = {
    clientRef: null,
    userRef: null,
    autorNombre: 'Equipo GEN Yoga',
    popupTpl: { ...DEFAULT_POPUP_TPL },
    emailTpl: { ...DEFAULT_EMAIL_TPL },
    recipients: [],
    excludedSyntheticCount: 0,
    selectedEmails: new Set(),
    recipientsLoaded: false,
    recipientSearch: '',
    postsCache: [],
    previewMode: 'popup', // 'popup' | 'feed' | 'email'
    publishing: false,
    pendingPopupQueue: [],
    activePopupPub: null,
  };

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeHex(val, fallback) {
    const raw = String(val || '').trim();
    return /^#[0-9a-f]{6}$/i.test(raw) ? raw : fallback;
  }

  function formatDateEs(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        timeZone: 'Europe/Madrid',
      });
    } catch (_) {
      return String(iso).slice(0, 10);
    }
  }

  function formatDateTimeEs(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Madrid',
      });
    } catch (_) {
      return String(iso).slice(0, 16);
    }
  }

  function renderParagraphsHtml(rawText, bodySize, lineHeight, textColor) {
    const norm = String(rawText || '').replace(/\r\n/g, '\n').trim();
    if (!norm) {
      return `<p style="margin:0;font-size:${bodySize};line-height:${lineHeight};color:${textColor};opacity:0.55;font-style:italic">Escribe aquí el mensaje que deseas compartir con la comunidad…</p>`;
    }
    return norm
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean)
      .map((block) => {
        const html = esc(block).replace(/\n/g, '<br>');
        return `<p style="margin:0 0 12px 0;font-size:${bodySize};line-height:${lineHeight};color:${textColor};">${html}</p>`;
      })
      .join('');
    if (!listEl.dataset.delegatedToggle) {
      listEl.dataset.delegatedToggle = '1';
      listEl.addEventListener('change', (ev) => {
        const cb = ev.target && ev.target.closest ? ev.target.closest('input[data-com-recip-email]') : null;
        if (!cb) return;
        const email = cb.getAttribute('data-com-recip-email');
        if (email) toggleDestinatario(email, cb.checked);
      });
    }
  }

  function normalizePopupTpl(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      font: FONT_STACKS[src.font] ? src.font : DEFAULT_POPUP_TPL.font,
      size: SIZE_MAP[src.size] ? src.size : DEFAULT_POPUP_TPL.size,
      theme: THEMES[src.theme] ? src.theme : DEFAULT_POPUP_TPL.theme,
      bgColor: safeHex(src.bgColor, DEFAULT_POPUP_TPL.bgColor),
      accentColor: safeHex(src.accentColor, DEFAULT_POPUP_TPL.accentColor),
      textColor: safeHex(src.textColor, DEFAULT_POPUP_TPL.textColor),
      buttonText: String(src.buttonText || DEFAULT_POPUP_TPL.buttonText).trim().slice(0, 40) || 'Entendido',
      showLogo: src.showLogo !== false,
    };
  }

  function normalizeEmailTpl(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      font: FONT_STACKS[src.font] ? src.font : DEFAULT_EMAIL_TPL.font,
      size: SIZE_MAP[src.size] ? src.size : DEFAULT_EMAIL_TPL.size,
      theme: THEMES[src.theme] ? src.theme : DEFAULT_EMAIL_TPL.theme,
      bgColor: safeHex(src.bgColor, DEFAULT_EMAIL_TPL.bgColor),
      accentColor: safeHex(src.accentColor, DEFAULT_EMAIL_TPL.accentColor),
      textColor: safeHex(src.textColor, DEFAULT_EMAIL_TPL.textColor),
      headerSubtitle: String(src.headerSubtitle ?? DEFAULT_EMAIL_TPL.headerSubtitle).trim().slice(0, 120),
      buttonText: String(src.buttonText ?? DEFAULT_EMAIL_TPL.buttonText).trim().slice(0, 50),
      buttonUrl: String(src.buttonUrl ?? DEFAULT_EMAIL_TPL.buttonUrl).trim().slice(0, 260),
      footerNote: String(src.footerNote ?? DEFAULT_EMAIL_TPL.footerNote).trim().slice(0, 240),
      showLogo: src.showLogo !== false,
    };
  }

  /**
   * Genera el HTML sobrio y elegante de la tarjeta Pop-up de GEN Yoga
   * (usado tanto en la vista previa del editor como en el pop-up real para los alumnos).
   */
  function buildPopupCardHtml(post, opts = {}) {
    const tpl = normalizePopupTpl(post.popup_template || state.popupTpl);
    const fontFamily = FONT_STACKS[tpl.font] || FONT_STACKS.serif;
    const sz = SIZE_MAP[tpl.size] || SIZE_MAP.md;
    const titulo = String(post.titulo || '').trim() || 'Comunicado del centro GEN Yoga';
    const etiqueta = String(post.etiqueta || 'Aviso del Centro').trim();
    const cuerpoHtml = renderParagraphsHtml(post.cuerpo, sz.body, sz.line, tpl.textColor);
    const firma = String(post.firma || '').trim();
    const fechaStr = post.publicado_at ? formatDateEs(post.publicado_at) : formatDateEs(new Date().toISOString());
    const isInteractive = opts.interactive === true;
    const closeHandler = opts.closeHandler || 'GENComunidad.cerrarPopupActual()';
    const logoSrc = opts.logoSrc || 'img/logo1.webp';

    return `
      <div style="background:${tpl.bgColor};color:${tpl.textColor};font-family:${fontFamily};border:1.5px solid ${tpl.accentColor}40;border-radius:28px;overflow:hidden;box-shadow:0 24px 60px rgba(38,22,12,0.28);width:100%;max-width:480px;margin:0 auto;position:relative;">
        <div style="height:5px;background:linear-gradient(90deg, ${tpl.accentColor}, ${tpl.textColor});"></div>
        <div style="padding:26px 26px 24px 26px;text-align:center;">
          ${isInteractive ? `<button type="button" onclick="${closeHandler}" aria-label="Cerrar aviso" style="position:absolute;top:16px;right:16px;width:36px;height:36px;border-radius:999px;border:1px solid ${tpl.textColor}1F;background:rgba(255,255,255,0.75);color:${tpl.textColor};font-size:15px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;">✕</button>` : ''}
          ${tpl.showLogo ? `<div style="margin:0 auto 14px auto;display:flex;justify-content:center;"><img src="${logoSrc}" alt="GEN Yoga" style="height:44px;width:auto;object-fit:contain;filter:brightness(0);opacity:0.86;"></div>` : ''}
          <div style="display:inline-flex;align-items:center;gap:6px;padding:4px 13px;border-radius:999px;background:${tpl.accentColor}1A;border:1px solid ${tpl.accentColor}44;color:${tpl.accentColor};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;margin-bottom:12px;">
            ${esc(etiqueta)}
          </div>
          <h3 style="margin:0 0 6px 0;font-size:${sz.title};line-height:1.25;font-weight:800;color:${tpl.textColor};font-family:${fontFamily};letter-spacing:-0.01em;">
            ${esc(titulo)}
          </h3>
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;color:${tpl.textColor};opacity:0.55;margin-bottom:18px;">
            GEN Yoga · ${esc(fechaStr)}
          </div>
          <div style="width:44px;height:1.5px;background:${tpl.accentColor}55;margin:0 auto 18px auto;"></div>
          <div style="text-align:left;max-height:260px;overflow-y:auto;padding-right:2px;">
            ${cuerpoHtml}
          </div>
          ${firma ? `<div style="margin-top:16px;padding-top:14px;border-top:1px solid ${tpl.textColor}18;font-size:13px;color:${tpl.textColor};opacity:0.78;font-style:italic;text-align:center;">${esc(firma)}</div>` : ''}
          <div style="margin-top:20px;">
            <button type="button" ${isInteractive ? `onclick="${closeHandler}"` : 'disabled'} style="width:100%;min-height:46px;border:none;border-radius:16px;background:${tpl.accentColor};color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:13px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;cursor:${isInteractive ? 'pointer' : 'default'};box-shadow:0 8px 20px ${tpl.accentColor}40;">
              ${esc(tpl.buttonText)}
            </button>
          </div>
          <div style="margin-top:10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:10.5px;color:${tpl.textColor};opacity:0.55;">
            Este mensaje permanecerá disponible en tu pestaña Comunidad
          </div>
        </div>
      </div>
    `;
  }

  function buildFeedCardHtml(post) {
    const tpl = normalizePopupTpl(post.popup_template || DEFAULT_POPUP_TPL);
    const fontFamily = FONT_STACKS[tpl.font] || FONT_STACKS.serif;
    const sz = SIZE_MAP[tpl.size] || SIZE_MAP.md;
    const titulo = String(post.titulo || '').trim() || 'Comunicado de la comunidad';
    const etiqueta = String(post.etiqueta || 'Comunidad').trim();
    const cuerpoHtml = renderParagraphsHtml(post.cuerpo, sz.body, sz.line, tpl.textColor);
    const firma = String(post.firma || '').trim();
    const fechaStr = post.publicado_at ? formatDateEs(post.publicado_at) : formatDateEs(new Date().toISOString());

    return `
      <article style="background:${tpl.bgColor};border:1px solid ${tpl.accentColor}35;border-left:4px solid ${tpl.accentColor};border-radius:22px;padding:22px 24px;box-shadow:0 4px 18px rgba(38,22,12,0.05);font-family:${fontFamily};color:${tpl.textColor};">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
          <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 11px;border-radius:999px;background:${tpl.accentColor}1A;border:1px solid ${tpl.accentColor}38;color:${tpl.accentColor};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;">
            ${esc(etiqueta)}
          </span>
          <span style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;color:${tpl.textColor};opacity:0.55;font-weight:600;">
            ${esc(fechaStr)}
          </span>
        </div>
        <h3 style="margin:0 0 12px 0;font-size:${sz.title};line-height:1.25;font-weight:800;color:${tpl.textColor};font-family:${fontFamily};">
          ${esc(titulo)}
        </h3>
        <div>${cuerpoHtml}</div>
        ${firma ? `<div style="margin-top:12px;padding-top:10px;border-top:1px solid ${tpl.textColor}14;font-size:13px;color:${tpl.textColor};opacity:0.75;font-style:italic;">${esc(firma)}</div>` : ''}
      </article>
    `;
  }

  function buildEmailPreviewHtml(post) {
    const tpl = normalizeEmailTpl(post.email_template || state.emailTpl);
    const fontFamily = FONT_STACKS[tpl.font] || FONT_STACKS.serif;
    const sz = SIZE_MAP[tpl.size] || SIZE_MAP.md;
    const titulo = String(post.titulo || '').trim() || 'Comunicado del centro GEN Yoga';
    const asunto = String(post.email_asunto || titulo).trim();
    const etiqueta = String(post.etiqueta || 'Comunidad').trim();
    const cuerpoHtml = renderParagraphsHtml(post.cuerpo, sz.body, sz.line, tpl.textColor);
    const firma = String(post.firma || '').trim();

    return `
      <div style="background:#f0ebe3;border-radius:20px;padding:14px;border:1px solid rgba(78,52,46,0.12);">
        <div style="font-size:11px;color:#5a3b30;margin-bottom:10px;padding:8px 12px;background:#fff;border-radius:12px;border:1px solid rgba(78,52,46,0.08);">
          <div><strong>De:</strong> GEN Yoga &lt;hola@genyoga.studio&gt;</div>
          <div style="margin-top:2px;"><strong>Asunto:</strong> ${esc(asunto)}</div>
        </div>
        <div style="background:${tpl.bgColor};border-radius:20px;overflow:hidden;border:1px solid ${tpl.accentColor}35;box-shadow:0 10px 24px rgba(38,22,12,0.08);font-family:${fontFamily};color:${tpl.textColor};">
          <div style="background:linear-gradient(135deg, ${tpl.textColor} 0%, ${tpl.accentColor} 100%);padding:24px 20px;text-align:center;color:#fff;">
            ${tpl.showLogo ? `<img src="img/logo1.webp" alt="GEN Yoga" style="height:38px;width:auto;margin:0 auto 10px auto;display:block;filter:brightness(0) invert(1);">` : ''}
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:10px;letter-spacing:0.14em;text-transform:uppercase;opacity:0.86;">${esc(tpl.headerSubtitle)}</div>
            <div style="margin-top:10px;"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.3);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">${esc(etiqueta)}</span></div>
            <div style="margin-top:10px;font-size:${sz.title};font-weight:800;line-height:1.25;font-family:${fontFamily};">${esc(titulo)}</div>
          </div>
          <div style="padding:22px 22px 18px 22px;">
            <p style="margin:0 0 12px 0;font-size:${sz.body};color:${tpl.textColor};">Hola <strong>Alumna/o</strong>,</p>
            ${cuerpoHtml}
            ${tpl.buttonText ? `<div style="text-align:center;margin:20px 0 8px 0;"><span style="display:inline-block;background:${tpl.accentColor};color:#fff;padding:11px 22px;border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:12px;font-weight:800;">${esc(tpl.buttonText)}</span></div>` : ''}
            ${firma ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid ${tpl.textColor}18;font-size:13px;opacity:0.82;font-style:italic;">${esc(firma)}</div>` : ''}
          </div>
          <div style="background:rgba(38,22,12,0.03);padding:14px 18px;text-align:center;border-top:1px solid ${tpl.textColor}12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;color:${tpl.textColor};opacity:0.65;">
            ${esc(tpl.footerNote || 'GEN Yoga · Albacete')}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // ADMIN: Carga de plantillas, destinatarios reales y publicaciones
  // =========================================================================
  function getClient() {
    return state.clientRef || window.client || window.supabaseClient || null;
  }

  function getActiveUser() {
    return state.userRef || window.currentUser || null;
  }

  function readComposerForm() {
    const titulo = String(document.getElementById('com-input-titulo')?.value || '').trim();
    const etiqueta = String(document.getElementById('com-input-etiqueta')?.value || 'Aviso del Centro').trim();
    const cuerpo = String(document.getElementById('com-input-cuerpo')?.value || '').trim();
    const firma = String(document.getElementById('com-input-firma')?.value || '').trim();
    const esPopup = Boolean(document.getElementById('com-check-popup')?.checked);
    const enviarEmail = Boolean(document.getElementById('com-check-email')?.checked);
    const emailAsunto = String(document.getElementById('com-email-asunto')?.value || '').trim() || titulo;
    return {
      titulo,
      etiqueta,
      cuerpo,
      firma,
      es_popup: esPopup,
      enviar_email: enviarEmail,
      email_asunto: emailAsunto,
      popup_template: { ...state.popupTpl },
      email_template: { ...state.emailTpl },
    };
  }

  function syncTemplateControlsFromState() {
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && el.value !== String(v ?? '')) el.value = String(v ?? '');
    };
    setVal('com-popup-font', state.popupTpl.font);
    setVal('com-popup-size', state.popupTpl.size);
    setVal('com-popup-bg', state.popupTpl.bgColor);
    setVal('com-popup-accent', state.popupTpl.accentColor);
    setVal('com-popup-btn-text', state.popupTpl.buttonText);

    setVal('com-email-font', state.emailTpl.font);
    setVal('com-email-size', state.emailTpl.size);
    setVal('com-email-bg', state.emailTpl.bgColor);
    setVal('com-email-accent', state.emailTpl.accentColor);
    setVal('com-email-subtitle', state.emailTpl.headerSubtitle);
    setVal('com-email-btn-text', state.emailTpl.buttonText);
    setVal('com-email-footer', state.emailTpl.footerNote);

    document.querySelectorAll('[data-com-popup-theme]').forEach((btn) => {
      const active = btn.getAttribute('data-com-popup-theme') === state.popupTpl.theme;
      btn.style.outline = active ? '2px solid #3C2A21' : 'none';
      btn.style.outlineOffset = active ? '2px' : '0';
    });
    document.querySelectorAll('[data-com-email-theme]').forEach((btn) => {
      const active = btn.getAttribute('data-com-email-theme') === state.emailTpl.theme;
      btn.style.outline = active ? '2px solid #3C2A21' : 'none';
      btn.style.outlineOffset = active ? '2px' : '0';
    });
  }

  function updatePublishSummary() {
    const form = readComposerForm();
    const popupBox = document.getElementById('com-popup-editor-box');
    const emailBox = document.getElementById('com-email-editor-box');
    if (popupBox) popupBox.classList.toggle('hidden', !form.es_popup);
    if (emailBox) emailBox.classList.toggle('hidden', !form.enviar_email);

    // Sincronizar asunto automáticamente si estaba vacío o igual al título previo
    const asuntoInput = document.getElementById('com-email-asunto');
    if (asuntoInput && !asuntoInput.dataset.userEdited) {
      asuntoInput.value = form.titulo;
    }

    // Cambiar pestaña de vista previa de forma intuitiva al activar un canal
    const summaryEl = document.getElementById('com-publish-summary-badges');
    if (summaryEl) {
      const badges = [
        `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-olive/10 text-olive border border-olive/25"><i class="ph-bold ph-chats-circle"></i> Se publicará en Comunidad</span>`,
      ];
      if (form.es_popup) {
        badges.push(`<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-300"><i class="ph-bold ph-bell-ringing"></i> Pop-up al entrar a todos los usuarios</span>`);
      }
      if (form.enviar_email) {
        const nSel = state.selectedEmails.size;
        badges.push(`<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200"><i class="ph-bold ph-envelope-simple"></i> Correo electrónico a ${nSel} ${nSel === 1 ? 'persona' : 'personas'}</span>`);
      }
      summaryEl.innerHTML = badges.join('');
    }

    const btnPub = document.getElementById('com-btn-publicar');
    if (btnPub) {
      const canSubmit = form.titulo.length >= 2 && form.cuerpo.length >= 4 && (!form.enviar_email || state.selectedEmails.size > 0);
      btnPub.disabled = state.publishing || !canSubmit;
    }

    renderLivePreview();
  }

  function renderLivePreview() {
    const host = document.getElementById('com-live-preview-host');
    if (!host) return;
    const form = readComposerForm();

    ['popup', 'feed', 'email'].forEach((mode) => {
      const btn = document.getElementById(`com-prev-tab-${mode}`);
      if (!btn) return;
      if (state.previewMode === mode) {
        btn.className = 'px-3 py-1.5 rounded-xl text-[11px] font-bold bg-cocoa text-white transition cursor-pointer';
      } else {
        btn.className = 'px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white/80 text-cocoa border border-cocoa/15 hover:bg-white transition cursor-pointer';
      }
    });

    if (state.previewMode === 'popup') {
      host.innerHTML = `
        <div class="rounded-2xl p-4 sm:p-5" style="background:rgba(38,22,12,0.58);">
          ${buildPopupCardHtml(form, { interactive: false })}
        </div>`;
    } else if (state.previewMode === 'email') {
      host.innerHTML = buildEmailPreviewHtml(form);
    } else {
      host.innerHTML = buildFeedCardHtml(form);
    }
  }

  const CORCHO_STORAGE_PREFIX = 'https://jkjifmrrlyncuwpjhxvk.supabase.co/storage/v1/object/public/comunidad-corcho/';
  function isSafeCorchoImageUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    return rawUrl.trim().startsWith(CORCHO_STORAGE_PREFIX);
  }

  function renderRecipientsList() {
    const listEl = document.getElementById('com-recipients-list');
    const countEl = document.getElementById('com-recipients-counter');
    const excludedEl = document.getElementById('com-recipients-excluded-note');
    if (!listEl) return;

    const q = state.recipientSearch.trim().toLowerCase();
    const filtered = state.recipients.filter((r) => {
      if (!q) return true;
      return String(r.nombre || '').toLowerCase().includes(q) || String(r.email || '').toLowerCase().includes(q);
    });

    if (countEl) {
      countEl.textContent = `${state.selectedEmails.size} seleccionados de ${state.recipients.length} correos reales`;
    }
    if (excludedEl) {
      excludedEl.textContent = state.excludedSyntheticCount > 0
        ? `${state.excludedSyntheticCount} cuentas de mostrador o teléfono (sin correo real) excluidas automáticamente.`
        : 'Solo se muestran cuentas con correo electrónico real.';
    }

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="p-4 text-center text-xs text-cocoa/50 italic">No hay destinatarios que coincidan con la búsqueda.</div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((r) => {
        const checked = state.selectedEmails.has(r.email);
        const bajaTag = r.newsletter_baja
          ? `<span class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">Baja correo</span>`
          : '';
        const noComTag = r.rgpd_acepta_comunicaciones === false
          ? `<span class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">No comerciales</span>`
          : '';
        const manualTag = r.origen === 'manual'
          ? `<span class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-olive/10 text-olive border border-olive/20">Externo</span>`
          : '';
        return `
          <label class="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border ${checked ? 'border-olive/35 bg-olive/[0.06]' : 'border-cocoa/10 bg-white'} hover:bg-sand/15 cursor-pointer transition">
            <div class="flex items-center gap-2.5 min-w-0">
              <input type="checkbox" ${checked ? 'checked' : ''} data-com-recip-email="${esc(r.email)}"
                class="w-4 h-4 rounded accent-olive shrink-0 cursor-pointer">
              <div class="min-w-0">
                <div class="text-xs font-bold text-cocoa truncate">${esc(r.nombre)}</div>
                <div class="text-[11px] text-cocoa/60 truncate">${esc(r.email)}</div>
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">${manualTag}${bajaTag}${noComTag}</div>
          </label>
        `;
      })
      .join('');
    if (!listEl.dataset.delegatedToggle) {
      listEl.dataset.delegatedToggle = '1';
      listEl.addEventListener('change', (ev) => {
        const cb = ev.target && ev.target.closest ? ev.target.closest('input[data-com-recip-email]') : null;
        if (!cb) return;
        const email = cb.getAttribute('data-com-recip-email');
        if (email) toggleDestinatario(email, cb.checked);
      });
    }
  }

  async function cargarDestinatariosAdmin(force = false) {
    if (state.recipientsLoaded && !force) {
      renderRecipientsList();
      return;
    }
    const supa = getClient();
    if (!supa) return;
    const listEl = document.getElementById('com-recipients-list');
    if (listEl) {
      listEl.innerHTML = `<div class="p-4 text-center text-xs text-cocoa/50">Cargando usuarios con correo real…</div>`;
    }
    try {
      const { data, error } = await supa.rpc('obtener_destinatarios_comunidad_admin');
      if (error) throw error;
      const arr = Array.isArray(data?.destinatarios) ? data.destinatarios : [];
      state.recipients = arr;
      state.excludedSyntheticCount = Number(data?.excluidos_sinteticos || 0);
      // Por defecto seleccionar todos los que tienen correo real y NO se han dado de baja
      state.selectedEmails = new Set(
        arr.filter((r) => !r.newsletter_baja).map((r) => r.email),
      );
      state.recipientsLoaded = true;
      renderRecipientsList();
      updatePublishSummary();
    } catch (err) {
      console.error('Error cargando destinatarios reales de Comunidad:', err);
      if (listEl) {
        listEl.innerHTML = `<div class="p-4 text-center text-xs text-rose-700">No se pudo cargar la lista de correos (${esc(err?.message || 'error')}).</div>`;
      }
    }
  }

  async function cargarPlantillasAdmin() {
    const supa = getClient();
    if (!supa) return;
    try {
      const { data, error } = await supa.from('comunidad_plantillas').select('tipo, config');
      if (error || !Array.isArray(data)) return;
      data.forEach((row) => {
        if (row.tipo === 'popup') state.popupTpl = normalizePopupTpl(row.config);
        if (row.tipo === 'email') state.emailTpl = normalizeEmailTpl(row.config);
      });
      syncTemplateControlsFromState();
      renderLivePreview();
    } catch (err) {
      console.warn('Error cargando plantillas de Comunidad:', err);
    }
  }

  async function guardarPlantillaPredeterminada(tipo) {
    const supa = getClient();
    if (!supa) return;
    const cfg = tipo === 'email' ? normalizeEmailTpl(state.emailTpl) : normalizePopupTpl(state.popupTpl);
    try {
      const { error } = await supa
        .from('comunidad_plantillas')
        .upsert({
          tipo,
          config: cfg,
          updated_by: getActiveUser()?.id || null,
          updated_at: new Date().toISOString(),
        });
      if (error) throw error;
      if (typeof Swal !== 'undefined') {
        Swal.fire({
          icon: 'success',
          title: 'Plantilla guardada',
          text: `Este diseño se usará como predeterminado en las próximas publicaciones (${tipo === 'email' ? 'correo electrónico' : 'pop-up'}).`,
          timer: 2000,
          showConfirmButton: false,
        });
      }
    } catch (err) {
      console.error('Error guardando plantilla:', err);
      if (typeof Swal !== 'undefined') {
        Swal.fire({ icon: 'error', title: 'No se pudo guardar', text: err?.message || 'Inténtalo de nuevo.', confirmButtonColor: '#D27D60' });
      }
    }
  }

  async function cargarHistorialAdmin() {
    const supa = getClient();
    const host = document.getElementById('com-admin-historial-lista');
    if (!supa || !host) return;
    host.innerHTML = `<div class="p-6 text-center text-xs text-cocoa/50">Cargando publicaciones de la comunidad…</div>`;
    try {
      const { data: posts, error } = await supa
        .from('comunidad_publicaciones')
        .select('*')
        .order('publicado_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      state.postsCache = Array.isArray(posts) ? posts : [];

      // Contar lecturas por publicación
      const readCounts = {};
      if (state.postsCache.length > 0) {
        const ids = state.postsCache.map((p) => p.id);
        const { data: lects } = await supa
          .from('comunidad_lecturas')
          .select('publicacion_id')
          .in('publicacion_id', ids);
        (lects || []).forEach((l) => {
          readCounts[l.publicacion_id] = (readCounts[l.publicacion_id] || 0) + 1;
        });
      }

      if (state.postsCache.length === 0) {
        host.innerHTML = `
          <div class="rounded-2xl border border-dashed border-cocoa/20 bg-white/60 p-8 text-center">
            <i class="ph-duotone ph-chats-circle text-3xl text-olive mb-2"></i>
            <p class="text-sm font-bold text-cocoa">Aún no hay comunicados en Comunidad</p>
            <p class="text-xs text-cocoa/60 mt-1">Redacta arriba tu primer mensaje y pulsa <strong>PUBLICAR</strong> para compartirlo con el centro.</p>
          </div>`;
        return;
      }

      host.innerHTML = state.postsCache
        .map((p) => {
          const vistos = readCounts[p.id] || 0;
          const popupBadge = p.es_popup
            ? (p.popup_activo
              ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-300">Pop-up activo · ${vistos} visto${vistos === 1 ? '' : 's'}</span>`
              : `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-cocoa/60 border border-cocoa/15">Pop-up pausado · ${vistos} visto${vistos === 1 ? '' : 's'}</span>`)
            : `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-olive/10 text-olive border border-olive/25">Solo Comunidad</span>`;
          const emailBadge = p.enviar_email
            ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">✉️ ${p.email_enviados_count || 0}/${p.email_destinatarios_count || 0} correos</span>`
            : '';
          const visBadge = p.visible_comunidad
            ? ''
            : `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">Oculto</span>`;

          return `
            <div class="rounded-2xl border border-cocoa/10 bg-white/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[10px] font-black uppercase tracking-wider text-olive">${esc(p.etiqueta || 'Comunidad')}</span>
                  <span class="text-[10px] text-cocoa/45">· ${esc(formatDateTimeEs(p.publicado_at))}</span>
                  ${popupBadge}
                  ${emailBadge}
                  ${visBadge}
                </div>
                <div class="text-sm font-black text-cocoa truncate">${esc(p.titulo)}</div>
                <p class="text-xs text-cocoa/70 line-clamp-2">${esc(p.cuerpo)}</p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                <button type="button" onclick="GENComunidad.verPreviewGuardada('${esc(p.id)}')"
                  class="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-stone-100 hover:bg-stone-200 text-cocoa transition cursor-pointer">
                  <i class="ph-bold ph-eye"></i> Ver
                </button>
                ${p.es_popup ? `
                <button type="button" onclick="GENComunidad.togglePopupActivo('${esc(p.id)}', ${!p.popup_activo})"
                  class="px-3 py-1.5 rounded-xl text-[11px] font-bold ${p.popup_activo ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200' : 'bg-olive/10 hover:bg-olive/20 text-olive border border-olive/25'} transition cursor-pointer">
                  ${p.popup_activo ? 'Pausar pop-up' : 'Reactivar pop-up'}
                </button>` : ''}
                <button type="button" onclick="GENComunidad.eliminarPublicacion('${esc(p.id)}')"
                  class="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer">
                  <i class="ph-bold ph-trash"></i>
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    } catch (err) {
      console.error('Error cargando historial Comunidad:', err);
      host.innerHTML = `<div class="p-4 text-center text-xs text-rose-700">Error cargando publicaciones: ${esc(err?.message || '')}</div>`;
    }
  }

  async function enviarCorreoPruebaAdmin() {
    const supa = getClient();
    if (!supa) return;
    const form = readComposerForm();
    if (!form.titulo || !form.cuerpo) {
      Swal.fire({ icon: 'warning', title: 'Completa título y mensaje', text: 'Escribe un título y un mensaje antes de enviarte una prueba.', confirmButtonColor: '#6F6A44' });
      return;
    }
    const defaultEmail = getActiveUser()?.email || '';
    const res = await Swal.fire({
      title: 'Enviar correo de prueba',
      input: 'email',
      inputValue: defaultEmail,
      inputLabel: '¿A qué correo quieres enviarte la vista previa?',
      inputPlaceholder: 'tu@correo.com',
      showCancelButton: true,
      confirmButtonText: 'Enviar prueba',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#6F6A44',
    });
    if (!res.isConfirmed || !res.value) return;

    try {
      const { data, error } = await supa.functions.invoke('send-newsletter', {
        body: {
          action: 'test',
          test_email: String(res.value).trim(),
          campaign: {
            titulo: form.titulo,
            asunto: form.email_asunto || form.titulo,
            etiqueta: form.etiqueta,
            cuerpo: form.cuerpo,
            boton_texto: form.email_template.buttonText || null,
            boton_url: form.email_template.buttonUrl || null,
            idioma: 'es',
            template_config: { ...form.email_template, firma: form.firma },
          },
        },
      });
      if (error || !data?.ok) {
        throw new Error(data?.error || error?.message || 'No se pudo enviar la prueba.');
      }
      Swal.fire({
        icon: 'success',
        title: 'Correo de prueba enviado',
        text: `Revisa la bandeja de entrada de ${res.value} (llega con el prefijo [PRUEBA]).`,
        confirmButtonColor: '#6F6A44',
      });
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error en la prueba', text: err?.message || 'Inténtalo de nuevo.', confirmButtonColor: '#D27D60' });
    }
  }

  /**
   * Botón PUBLICAR con confirmación explícita y casilla obligatoria anti-errores.
   */
  async function solicitarPublicar() {
    if (state.publishing) return;
    const supa = getClient();
    if (!supa) return;

    const form = readComposerForm();
    if (form.titulo.length < 2 || form.cuerpo.length < 4) {
      Swal.fire({ icon: 'warning', title: 'Faltan datos', text: 'Escribe un título y un mensaje antes de publicar.', confirmButtonColor: '#6F6A44' });
      return;
    }
    const selectedList = Array.from(state.selectedEmails);
    if (form.enviar_email && selectedList.length === 0) {
      Swal.fire({ icon: 'warning', title: 'Sin destinatarios seleccionados', text: 'Has marcado enviar por correo electrónico pero no hay ningún destinatario seleccionado.', confirmButtonColor: '#6F6A44' });
      return;
    }

    const impactoItems = [
      `<li class="flex items-start gap-2"><span class="text-olive font-black">1.</span><span>Se publicará oficialmente en la pestaña <strong>Comunidad</strong> (visible para todos los usuarios del centro).</span></li>`,
    ];
    let stepNum = 2;
    if (form.es_popup) {
      impactoItems.push(`<li class="flex items-start gap-2"><span class="text-amber-700 font-black">${stepNum++}.</span><span><strong>Aparecerá un POP-UP automático</strong> a todos los usuarios la próxima vez que entren en la web o en la app móvil (solo una vez por usuario).</span></li>`);
    }
    if (form.enviar_email) {
      impactoItems.push(`<li class="flex items-start gap-2"><span class="text-rose-700 font-black">${stepNum++}.</span><span><strong>Se enviará un CORREO ELECTRÓNICO MASIVO a ${selectedList.length} ${selectedList.length === 1 ? 'persona' : 'personas'}</strong> desde <code>hola@genyoga.studio</code> con el asunto <em>"${esc(form.email_asunto)}"</em>. Esta acción no se puede deshacer.</span></li>`);
    }

    const confirmRes = await Swal.fire({
      icon: form.enviar_email || form.es_popup ? 'warning' : 'question',
      title: 'Confirmar publicación oficial',
      html: `
        <div class="text-left space-y-3 text-xs text-cocoa">
          <div class="rounded-2xl bg-sand/25 border border-cocoa/15 p-3">
            <div class="text-[10px] font-black uppercase tracking-wider text-olive">${esc(form.etiqueta)}</div>
            <div class="text-sm font-black text-cocoa mt-0.5">${esc(form.titulo)}</div>
          </div>
          <div class="rounded-2xl ${form.enviar_email ? 'bg-rose-50/80 border-rose-200' : 'bg-amber-50/80 border-amber-200'} border p-3.5 space-y-2">
            <div class="font-black text-cocoa text-xs uppercase tracking-wider">Al pulsar "Confirmar y publicar" ocurrirá lo siguiente:</div>
            <ul class="space-y-1.5 text-xs leading-relaxed">${impactoItems.join('')}</ul>
          </div>
          <label class="flex items-start gap-2.5 p-3 rounded-xl bg-white border-2 border-cocoa/20 cursor-pointer select-none">
            <input id="swal-com-confirm-check" type="checkbox" class="mt-0.5 w-4 h-4 accent-olive shrink-0 cursor-pointer">
            <span class="text-xs font-bold text-cocoa leading-snug">He revisado el texto${form.enviar_email ? ` y los ${selectedList.length} destinatarios` : ''} y confirmo que quiero publicar ahora.</span>
          </label>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Sí, publicar ahora',
      cancelButtonText: 'Cancelar y revisar',
      confirmButtonColor: form.enviar_email ? '#b91c1c' : '#5f6448',
      cancelButtonColor: '#6b7280',
      didOpen: () => {
        const confirmBtn = Swal.getConfirmButton();
        const chk = document.getElementById('swal-com-confirm-check');
        if (confirmBtn) confirmBtn.disabled = true;
        if (chk && confirmBtn) {
          chk.addEventListener('change', () => {
            confirmBtn.disabled = !chk.checked;
          });
        }
      },
      preConfirm: () => {
        const chk = document.getElementById('swal-com-confirm-check');
        if (!chk || !chk.checked) {
          Swal.showValidationMessage('Marca la casilla de confirmación antes de publicar.');
          return false;
        }
        return true;
      },
    });

    if (!confirmRes.isConfirmed) return;

    state.publishing = true;
    const btnPub = document.getElementById('com-btn-publicar');
    const prevHtml = btnPub ? btnPub.innerHTML : '';
    if (btnPub) {
      btnPub.disabled = true;
      btnPub.innerHTML = `<i class="ph-duotone ph-spinner animate-spin text-lg"></i> Publicando…`;
    }

    try {
      const autorNombre = state.autorNombre || 'Equipo GEN Yoga';

      // 1. Insertar publicación oficial en Comunidad (y activar pop-up si procede)
      const { data: pubRow, error: pubErr } = await supa
        .from('comunidad_publicaciones')
        .insert({
          titulo: form.titulo,
          etiqueta: form.etiqueta,
          cuerpo: form.cuerpo,
          firma: form.firma,
          es_popup: form.es_popup,
          popup_activo: form.es_popup,
          popup_template: form.popup_template,
          enviar_email: form.enviar_email,
          email_asunto: form.enviar_email ? form.email_asunto : null,
          email_template: form.email_template,
          email_destinatarios_count: form.enviar_email ? selectedList.length : 0,
          visible_comunidad: true,
          autor_id: getActiveUser()?.id || null,
          autor_nombre: autorNombre,
          publicado_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (pubErr || !pubRow) throw pubErr || new Error('No se pudo guardar la publicación.');

      // 2. Si marcó enviar por correo electrónico, crear campaña personalizada y enviar vía send-newsletter
      let emailReport = null;
      if (form.enviar_email && selectedList.length > 0) {
        const { data: campRow, error: campErr } = await supa
          .from('newsletter_campaigns')
          .insert({
            titulo: form.titulo,
            asunto: form.email_asunto || form.titulo,
            etiqueta: form.etiqueta,
            cuerpo: form.cuerpo,
            boton_texto: form.email_template.buttonText || null,
            boton_url: form.email_template.buttonUrl || null,
            idioma: 'es',
            audiencia: 'personalizada',
            destinatarios_emails: selectedList,
            incluir_contactos_manuales: false,
            estado: 'borrador',
            autor_id: getActiveUser()?.id || null,
            template_config: { ...form.email_template, firma: form.firma },
          })
          .select('id')
          .single();

        if (campErr || !campRow) {
          throw new Error(`La publicación se guardó en Comunidad, pero falló al preparar el envío de correo: ${campErr?.message || ''}`);
        }

        const { data: sendRes, error: sendErr } = await supa.functions.invoke('send-newsletter', {
          body: { action: 'send', campaign_id: campRow.id },
        });
        if (sendErr || !sendRes?.ok) {
          throw new Error(`La publicación ya está visible en Comunidad, pero el correo devolvió error: ${sendRes?.error || sendErr?.message || 'Error en envío'}`);
        }

        emailReport = sendRes;
        await supa
          .from('comunidad_publicaciones')
          .update({
            email_campaign_id: campRow.id,
            email_destinatarios_count: Number(sendRes.total_destinatarios || selectedList.length),
            email_enviados_count: Number(sendRes.total_enviados || 0),
            email_errores_count: Number(sendRes.total_errores || 0),
            updated_at: new Date().toISOString(),
          })
          .eq('id', pubRow.id);
      }

      // Limpiar formulario tras publicar con éxito
      const tEl = document.getElementById('com-input-titulo');
      const cEl = document.getElementById('com-input-cuerpo');
      const aEl = document.getElementById('com-email-asunto');
      const chkPop = document.getElementById('com-check-popup');
      const chkEm = document.getElementById('com-check-email');
      if (tEl) tEl.value = '';
      if (cEl) cEl.value = '';
      if (aEl) { aEl.value = ''; delete aEl.dataset.userEdited; }
      if (chkPop) chkPop.checked = false;
      if (chkEm) chkEm.checked = false;
      updatePublishSummary();
      await cargarHistorialAdmin();

      const lines = ['✅ Publicado oficialmente en la pestaña <strong>Comunidad</strong>.'];
      if (form.es_popup) lines.push('🔔 Pop-up activado para todos los usuarios (se mostrará una sola vez al entrar).');
      if (emailReport) {
        lines.push(`✉️ Correos enviados: <strong>${emailReport.total_enviados}</strong> de ${emailReport.total_destinatarios}${emailReport.total_errores > 0 ? ` (${emailReport.total_errores} con error)` : ''}.`);
      }

      Swal.fire({
        icon: 'success',
        title: '¡Comunicado publicado!',
        html: `<div class="text-left text-xs space-y-1.5">${lines.map((l) => `<p>${l}</p>`).join('')}</div>`,
        confirmButtonColor: '#5f6448',
      });
    } catch (err) {
      console.error('Error publicando en Comunidad:', err);
      Swal.fire({
        icon: 'error',
        title: 'Error al publicar',
        text: err?.message || 'No se pudo completar la publicación.',
        confirmButtonColor: '#D27D60',
      });
      await cargarHistorialAdmin();
    } finally {
      state.publishing = false;
      if (btnPub) {
        btnPub.innerHTML = prevHtml;
        updatePublishSummary();
      }
    }
  }

  async function togglePopupActivo(pubId, nextActivo) {
    const supa = getClient();
    if (!supa || !pubId) return;
    try {
      const { error } = await supa
        .from('comunidad_publicaciones')
        .update({ popup_activo: Boolean(nextActivo), updated_at: new Date().toISOString() })
        .eq('id', pubId);
      if (error) throw error;
      await cargarHistorialAdmin();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err?.message || 'No se pudo actualizar el pop-up.', confirmButtonColor: '#D27D60' });
    }
  }

  async function eliminarPublicacion(pubId) {
    const supa = getClient();
    if (!supa || !pubId) return;
    const res = await Swal.fire({
      icon: 'warning',
      title: '¿Eliminar publicación?',
      text: 'Dejará de aparecer en la pestaña Comunidad y su pop-up quedará desactivado.',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#b91c1c',
    });
    if (!res.isConfirmed) return;
    try {
      const { error } = await supa.from('comunidad_publicaciones').delete().eq('id', pubId);
      if (error) throw error;
      await cargarHistorialAdmin();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err?.message || 'No se pudo eliminar.', confirmButtonColor: '#D27D60' });
    }
  }

  function verPreviewGuardada(pubId) {
    const post = state.postsCache.find((p) => String(p.id) === String(pubId));
    if (!post) return;
    Swal.fire({
      html: buildPopupCardHtml(post, { interactive: false }),
      showConfirmButton: true,
      confirmButtonText: 'Cerrar vista previa',
      confirmButtonColor: '#5f6448',
      background: 'transparent',
      customClass: { popup: 'shadow-none' },
    });
  }

  // =========================================================================
  // ALUMNO: Muro de Comunidad + Pop-up único al entrar (web y app móvil)
  // =========================================================================
  async function cargarComunidadAlumno(supaClient, containerId) {
    const supa = supaClient || getClient();
    const host = document.getElementById(containerId || 'public-comunidad-lista');
    if (!supa || !host) return;

    host.innerHTML = `
      <div class="flex flex-col items-center justify-center py-12 gap-2 text-cocoa/50">
        <i class="ph-duotone ph-spinner animate-spin text-2xl text-olive"></i>
        <span class="text-xs font-semibold">Cargando comunicados de la comunidad…</span>
      </div>`;

    try {
      const { data, error } = await supa
        .from('comunidad_publicaciones')
        .select('id, titulo, etiqueta, cuerpo, firma, popup_template, autor_nombre, publicado_at')
        .eq('visible_comunidad', true)
        .order('publicado_at', { ascending: false })
        .limit(40);

      if (error) throw error;
      const posts = Array.isArray(data) ? data : [];

      if (posts.length === 0) {
        host.innerHTML = `
          <div class="max-w-xl mx-auto rounded-3xl border border-cocoa/10 bg-ivory/80 p-10 text-center shadow-xs">
            <img src="img/logo1.webp" alt="GEN Yoga" class="h-10 w-auto mx-auto mb-3 brightness-0 opacity-75">
            <h3 class="brand-font text-xl font-bold text-cocoa">Tu espacio de Comunidad</h3>
            <p class="text-xs sm:text-sm text-cocoa/65 mt-1.5 leading-relaxed">
              Aquí aparecerán los avisos del centro, novedades de horarios, eventos especiales y mensajes del equipo de GEN Yoga.
            </p>
          </div>`;
        return;
      }

      host.innerHTML = `<div class="max-w-3xl mx-auto space-y-5">${posts.map((p) => buildFeedCardHtml(p)).join('')}</div>`;

      // Marcar indicador visual de Comunidad como leído
      const dot = document.getElementById('nav-public-comunidad-dot');
      if (dot) dot.classList.add('hidden');
      try {
        localStorage.setItem('gy_comunidad_last_seen_at', posts[0].publicado_at || new Date().toISOString());
      } catch (_) {}
    } catch (err) {
      console.warn('Error cargando Comunidad:', err);
      host.innerHTML = `<div class="p-6 text-center text-xs text-cocoa/60">No se pudieron cargar los mensajes de Comunidad en este momento.</div>`;
    }
  }

  function popupSeenKey(userId, pubId) {
    return `gy_comunidad_popup_seen:${userId || 'anon'}:${pubId}`;
  }

  function ensurePopupOverlayElement() {
    let el = document.getElementById('gy-comunidad-popup-overlay');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'gy-comunidad-popup-overlay';
    el.className = 'gy-native-overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.style.cssText = 'display:none;position:fixed;inset:0;z-index:140000;background:rgba(28,18,12,0.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);align-items:center;justify-content:center;padding:max(calc(var(--gy-notch-shield-height, 0px) + 16px), 20px) 16px max(env(safe-area-inset-bottom, 0px), 20px);overflow-y:auto;';
    el.addEventListener('click', (ev) => {
      if (ev.target === el) {
        cerrarPopupActual();
      }
    });
    document.body.appendChild(el);
    return el;
  }

  function showNextPendingPopup() {
    if (window.__gyRgpdMandatoryOpen === true) return;
    if (!state.pendingPopupQueue.length) {
      state.activePopupPub = null;
      const overlay = document.getElementById('gy-comunidad-popup-overlay');
      if (overlay) overlay.style.display = 'none';
      return;
    }
    const next = state.pendingPopupQueue.shift();
    state.activePopupPub = next;
    const overlay = ensurePopupOverlayElement();
    overlay.innerHTML = buildPopupCardHtml(next, {
      interactive: true,
      closeHandler: 'GENComunidad.cerrarPopupActual()',
    });
    overlay.style.display = 'flex';
  }

  async function cerrarPopupActual() {
    const pub = state.activePopupPub;
    const overlay = document.getElementById('gy-comunidad-popup-overlay');
    if (overlay) overlay.style.display = 'none';
    state.activePopupPub = null;

    if (pub?.id) {
      try {
        localStorage.setItem(popupSeenKey(pub._uid, pub.id), '1');
      } catch (_) {}
      try {
        const supa = pub._supa || getClient();
        if (supa) {
          await supa.rpc('marcar_popup_comunidad_visto', { p_publicacion_id: pub.id });
        }
      } catch (err) {
        console.warn('No se pudo registrar lectura de pop-up en servidor:', err);
      }
    }

    if (state.pendingPopupQueue.length > 0) {
      setTimeout(showNextPendingPopup, 260);
    }
  }

  async function verificarPopupsComunidad(supaClient, userId) {
    if (window.__gyRgpdMandatoryOpen === true) return;
    const supa = supaClient || getClient();
    const uid = userId || window.currentUser?.id;
    if (!supa || !uid) return;

    try {
      const { data, error } = await supa.rpc('obtener_popups_pendientes_comunidad');
      if (error || !Array.isArray(data) || data.length === 0) return;

      const unseen = data.filter((p) => {
        try {
          return localStorage.getItem(popupSeenKey(uid, p.id)) !== '1';
        } catch (_) {
          return true;
        }
      });

      if (unseen.length > 0) {
        const dot = document.getElementById('nav-public-comunidad-dot');
        if (dot) dot.classList.remove('hidden');
        state.pendingPopupQueue = unseen.map((p) => ({ ...p, _uid: uid, _supa: supa }));
        showNextPendingPopup();
      }
    } catch (err) {
      console.warn('Error comprobando pop-ups de Comunidad:', err);
    }
  }

  // =========================================================================
  // FASE 2: HUB COMUNIDAD (Notificaciones · Corcho 3D · Foro)
  // =========================================================================
  const PAPER_STYLES = {
    crema: { label: 'Crema', bg: '#FFFBF0', border: '#E8D9B8', text: '#3C2A21' },
    amarillo: { label: 'Amarillo', bg: '#FEF3C7', border: '#F2D272', text: '#422B0D' },
    salvia: { label: 'Salvia', bg: '#ECFDF5', border: '#A7DFC2', text: '#163D2D' },
    rosa: { label: 'Rosa', bg: '#FCE7F3', border: '#F2B8D8', text: '#4D1936' },
    terracota: { label: 'Terracota', bg: '#FFEDD5', border: '#F5BA84', text: '#4D230B' },
    lavanda: { label: 'Lavanda', bg: '#EEF2FF', border: '#C7D2FE', text: '#242959' },
  };

  const PIN_STYLES = {
    terracota: { label: 'Terracota', top: '#E07A5F', base: '#9B3E26' },
    oliva: { label: 'Oliva', top: '#999463', base: '#4E4B2B' },
    dorado: { label: 'Dorado', top: '#E8C15A', base: '#9A6F15' },
    rojo: { label: 'Rojo', top: '#EF5350', base: '#991B1B' },
    azul: { label: 'Azul', top: '#60A5FA', base: '#1E40AF' },
  };

  const AVATAR_PALETTE = [
    '#6F6A44', '#AB593D', '#4E342E', '#2F6F5E', '#6B4C7A', '#3B5978', '#8C6D3F',
  ];

  const FORO_CATEGORIES = [
    'Todos',
    'General',
    'Yoga y Práctica',
    'Sugerencias',
    'Eventos y Quedadas',
    'Salud y Bienestar',
  ];

  const CORK_STAGE_W = 1560;
  const CORK_STAGE_H = 980;
  const CORK_MIN_X = 2;
  const CORK_MAX_X = 85;
  const CORK_MIN_Y = 2;
  const CORK_MAX_Y = 80;
  const CORK_SELECT_FIELDS = 'id, user_id, autor_publico, autor_inicial, texto, imagen_url, imagen_path, color_papel, color_chincheta, pos_x, pos_y, rotacion, created_at, updated_at';

  const hubState = {
    subTab: 'notificaciones', // 'notificaciones' | 'corcho' | 'foro'
    supa: null,
    userId: null,
    isAdmin: false,
    hostPrefix: 'public', // 'public' (profile.html) | 'native' (index.html) | 'admin'
    corchoNotas: [],
    corchoZoom: 1,
    corchoPanX: 0,
    corchoPanY: 0,
    corchoContainerId: null,
    corchoChannel: null,
    corchoRealtimeStatus: 'idle',
    corchoDraggingId: null,
    corchoStatusTimer: null,
    corchoVisibilityBound: false,
    foroTemas: [],
    foroCategoria: 'Todos',
    foroSearch: '',
    foroActiveTemaId: null,
    foroComentarios: [],
    foroContainerId: null,
    foroChannel: null,
    foroSyncTimer: null,
  };

  function avatarColorFor(nameOrInitial) {
    const str = String(nameOrInitial || 'G');
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
    return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
  }

  function renderAvatarCircle(initial, name, sizePx = 32) {
    const letter = esc(String(initial || String(name || 'G').charAt(0) || 'G').toUpperCase());
    const bg = avatarColorFor(name || letter);
    const fs = Math.max(11, Math.round(sizePx * 0.44));
    return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${sizePx}px;height:${sizePx}px;min-width:${sizePx}px;border-radius:999px;background:${bg};color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-weight:800;font-size:${fs}px;letter-spacing:0;box-shadow:0 2px 6px rgba(38,22,12,0.18);user-select:none;">${letter}</span>`;
  }

  function relativeTimeEs(iso) {
    if (!iso) return '';
    const diffMs = Date.now() - Date.parse(iso);
    if (!Number.isFinite(diffMs)) return formatDateEs(iso);
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'ahora mismo';
    if (mins < 60) return `hace ${mins} min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `hace ${hrs} h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `hace ${days} ${days === 1 ? 'día' : 'días'}`;
    return formatDateEs(iso);
  }

  function ensureCorchoStyles() {
    if (document.getElementById('gy-corcho-3d-styles')) return;
    const style = document.createElement('style');
    style.id = 'gy-corcho-3d-styles';
    style.textContent = `
      .gy-cork-frame {
        position: relative;
        border-radius: 26px;
        padding: 14px;
        background: linear-gradient(145deg, #6E472B 0%, #4E2F1B 48%, #3B2212 100%);
        box-shadow:
          0 24px 55px rgba(38, 22, 12, 0.34),
          0 6px 16px rgba(38, 22, 12, 0.22),
          inset 0 2px 3px rgba(255, 228, 196, 0.25),
          inset 0 -3px 6px rgba(0, 0, 0, 0.45);
      }
      @media (max-width: 640px) {
        .gy-cork-frame { padding: 9px; border-radius: 20px; }
      }
      .gy-cork-viewport {
        position: relative;
        width: 100%;
        height: min(68vh, 620px);
        min-height: 410px;
        border-radius: 16px;
        overflow: hidden;
        cursor: grab;
        touch-action: none;
        user-select: none;
        background-color: #BC8A57;
        background-image:
          radial-gradient(ellipse at 50% 25%, rgba(255, 237, 208, 0.22) 0%, rgba(72, 42, 18, 0.34) 100%),
          repeating-radial-gradient(circle at 17% 28%, rgba(92, 54, 24, 0.14) 0 1.4px, transparent 1.4px 9px),
          repeating-radial-gradient(circle at 73% 64%, rgba(255, 232, 195, 0.16) 0 1.2px, transparent 1.2px 11px),
          repeating-radial-gradient(circle at 41% 82%, rgba(74, 42, 16, 0.12) 0 1.8px, transparent 1.8px 13px),
          linear-gradient(125deg, #C79460 0%, #B7824E 50%, #A97442 100%);
        box-shadow:
          inset 0 10px 26px rgba(32, 16, 6, 0.48),
          inset 0 -6px 18px rgba(32, 16, 6, 0.28);
      }
      .gy-cork-viewport:active { cursor: grabbing; }
      .gy-cork-stage {
        position: absolute;
        left: 0;
        top: 0;
        width: 1560px;
        height: 980px;
        transform-origin: 0 0;
        will-change: transform;
      }
      .gy-cork-note {
        position: absolute;
        width: 215px;
        border-radius: 6px 6px 12px 6px;
        padding: 24px 14px 13px 14px;
        transform-origin: 50% 14px;
        transition: left 0.32s cubic-bezier(.22,.9,.32,1), top 0.32s cubic-bezier(.22,.9,.32,1), transform 0.22s cubic-bezier(.22,.9,.32,1), box-shadow 0.22s ease;
        box-shadow:
          0 14px 26px rgba(34, 18, 8, 0.32),
          0 4px 8px rgba(34, 18, 8, 0.20),
          inset 0 -10px 18px rgba(38, 22, 12, 0.04);
        cursor: grab;
        box-sizing: border-box;
      }
      .gy-cork-note:hover {
        z-index: 60 !important;
        box-shadow:
          0 22px 38px rgba(34, 18, 8, 0.40),
          0 8px 14px rgba(34, 18, 8, 0.24);
      }
      .gy-cork-note.is-dragging {
        transition: none !important;
        cursor: grabbing !important;
        z-index: 75 !important;
        box-shadow:
          0 26px 46px rgba(34, 18, 8, 0.46),
          0 10px 18px rgba(34, 18, 8, 0.28);
      }
      .gy-cork-note-del {
        position: absolute;
        top: 6px;
        right: 6px;
        width: 24px;
        height: 24px;
        border-radius: 999px;
        border: 1px solid rgba(190, 18, 60, 0.28);
        background: rgba(255, 241, 242, 0.92);
        color: #be123c;
        font-size: 11px;
        font-weight: 900;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        z-index: 6;
        opacity: 0.78;
        transition: opacity 0.15s, transform 0.15s, background 0.15s;
      }
      .gy-cork-note:hover .gy-cork-note-del,
      .gy-cork-note-del:hover {
        opacity: 1;
        background: #ffe4e6;
        transform: scale(1.08);
      }
      .gy-cork-live-dot {
        display: inline-block;
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: #22c55e;
        box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.25);
        flex-shrink: 0;
      }
      .gy-cork-live-dot.is-syncing {
        background: #f59e0b;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.25);
      }
      .gy-cork-live-dot.is-error {
        background: #ef4444;
        box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.25);
      }
      .gy-cork-note.is-polaroid {
        width: 235px;
        background: #FFFFFF !important;
        padding: 22px 11px 14px 11px;
        border-radius: 4px;
      }
      .gy-cork-note-corner {
        position: absolute;
        right: 0;
        bottom: 0;
        width: 20px;
        height: 20px;
        background: linear-gradient(315deg, rgba(0,0,0,0.09) 0%, rgba(255,255,255,0.45) 48%, transparent 52%);
        border-bottom-right-radius: 12px;
        pointer-events: none;
      }
      .gy-cork-pin {
        position: absolute;
        top: 6px;
        left: 50%;
        transform: translateX(-50%);
        width: 18px;
        height: 18px;
        border-radius: 999px;
        box-shadow:
          0 4px 7px rgba(24, 12, 4, 0.55),
          inset -3px -3px 5px rgba(0, 0, 0, 0.30),
          inset 3px 3px 4px rgba(255, 255, 255, 0.55);
        z-index: 4;
        pointer-events: none;
      }
      .gy-cork-pin::after {
        content: '';
        position: absolute;
        top: 13px;
        left: 10px;
        width: 12px;
        height: 5px;
        background: radial-gradient(ellipse at center, rgba(24,12,4,0.38) 0%, transparent 72%);
        transform: rotate(22deg);
        pointer-events: none;
      }
      .gy-cork-hud {
        position: absolute;
        z-index: 80;
        display: flex;
        align-items: center;
        gap: 6px;
        background: rgba(38, 22, 12, 0.78);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        padding: 6px 8px;
        border-radius: 14px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #fff;
      }
      .gy-cork-hud button {
        min-width: 32px;
        height: 32px;
        padding: 0 9px;
        border-radius: 10px;
        border: none;
        background: rgba(255, 255, 255, 0.14);
        color: #fff;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        transition: background 0.15s;
      }
      .gy-cork-hud button:hover { background: rgba(255, 255, 255, 0.28); }
    `;
    document.head.appendChild(style);
  }

  function getHubClient() {
    return hubState.supa || state.clientRef || window.client || window.nativeSupa || null;
  }

  function getHubUserId() {
    return hubState.userId || getActiveUser()?.id || null;
  }

  // Compresión de imagen en cliente (móvil/web) para subida rápida a Supabase Storage
  function compressImageToBlob(file, maxSide = 1200, quality = 0.82) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        reject(new Error('Selecciona una imagen válida (JPG, PNG o WebP).'));
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        reject(new Error('La imagen seleccionada es demasiado grande (máx. 15 MB).'));
        return;
      }
      const allowedExts = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif']);
      const rawExt = String((file.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const safeExt = allowedExts.has(rawExt) ? rawExt : 'jpg';
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => {
          // Si el navegador no decodifica (ej. HEIC), subir original si pesa <= 4.5MB
          if (file.size <= 4.5 * 1024 * 1024) {
            resolve({ blob: file, ext: safeExt, contentType: file.type });
          } else {
            reject(new Error('La imagen supera el límite de 5 MB.'));
          }
        };
        img.onload = () => {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const ratio = Math.min(maxSide / w, maxSide / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob(
            (blob) => {
              if (blob) {
                resolve({ blob, ext: 'webp', contentType: 'image/webp' });
              } else {
                canvas.toBlob(
                  (jpgBlob) => {
                    if (jpgBlob) resolve({ blob: jpgBlob, ext: 'jpg', contentType: 'image/jpeg' });
                    else reject(new Error('No se pudo procesar la imagen.'));
                  },
                  'image/jpeg',
                  quality,
                );
              }
            },
            'image/webp',
            quality,
          );
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function clampCorkCoords(xPct, yPct) {
    return {
      pos_x: Number(Math.max(CORK_MIN_X, Math.min(CORK_MAX_X, Number(xPct) || 50)).toFixed(2)),
      pos_y: Number(Math.max(CORK_MIN_Y, Math.min(CORK_MAX_Y, Number(yPct) || 50)).toFixed(2)),
    };
  }

  function noteLeftPx(posX) {
    return Math.round((Number(posX ?? 50) / 100) * CORK_STAGE_W);
  }

  function noteTopPx(posY) {
    return Math.round((Number(posY ?? 50) / 100) * CORK_STAGE_H);
  }

  function sortCorkNotes(notes) {
    return (Array.isArray(notes) ? notes : []).slice().sort((a, b) => {
      const ta = Date.parse(a?.updated_at || a?.created_at || 0) || 0;
      const tb = Date.parse(b?.updated_at || b?.created_at || 0) || 0;
      if (ta !== tb) return ta - tb;
      return String(a?.id || '').localeCompare(String(b?.id || ''));
    });
  }

  function pickFreeCorkSpot(existingNotes) {
    // Rejilla orgánica de 5 x 3 zonas dentro del corcho grande (1560x980)
    const slots = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        slots.push({
          x: 11 + col * 18 + (Math.random() * 4 - 2),
          y: 12 + row * 30 + (Math.random() * 5 - 2.5),
        });
      }
    }
    let best = slots[0];
    let bestMinDist = -1;
    for (const s of slots) {
      let minD = 9999;
      for (const n of existingNotes) {
        const dx = Number(n.pos_x) - s.x;
        const dy = Number(n.pos_y) - s.y;
        const d = Math.hypot(dx, dy);
        if (d < minD) minD = d;
      }
      if (minD > bestMinDist) {
        bestMinDist = minD;
        best = s;
      }
    }
    const rot = Number(((Math.random() * 7) - 3.5).toFixed(2));
    const clamped = clampCorkCoords(best.x, best.y);
    return {
      pos_x: clamped.pos_x,
      pos_y: clamped.pos_y,
      rotacion: rot,
    };
  }

  function applyCorkTransform(viewportId) {
    const vp = document.getElementById(viewportId);
    if (!vp) return;
    const stage = vp.querySelector('.gy-cork-stage');
    if (!stage) return;
    stage.style.transform = `translate3d(${hubState.corchoPanX}px, ${hubState.corchoPanY}px, 0) scale(${hubState.corchoZoom})`;
    const zoomLbl = document.getElementById(`${viewportId}-zoom-lbl`);
    if (zoomLbl) zoomLbl.textContent = `${Math.round(hubState.corchoZoom * 100)}%`;
  }

  function centerCorkViewport(viewportId) {
    const vp = document.getElementById(viewportId);
    if (!vp) return;
    const vw = vp.clientWidth || 360;
    const vh = vp.clientHeight || 460;
    // Escala inicial cómoda (en móvil ~0.62 para abarcar varias notas; en desktop ~0.85)
    const idealZoom = vw < 640 ? 0.65 : Math.min(0.95, Math.max(0.72, vw / 1280));
    hubState.corchoZoom = Number(idealZoom.toFixed(2));
    hubState.corchoPanX = Math.round((vw - CORK_STAGE_W * hubState.corchoZoom) / 2);
    hubState.corchoPanY = Math.round((vh - CORK_STAGE_H * hubState.corchoZoom) / 2);
    applyCorkTransform(viewportId);
  }

  function setCorchoHudStatus(text, tone = 'live', revertMs = 0) {
    const containerId = hubState.corchoContainerId;
    if (!containerId) return;
    const pill = document.getElementById(`${containerId}-status-pill`);
    if (!pill) return;
    if (hubState.corchoStatusTimer) {
      clearTimeout(hubState.corchoStatusTimer);
      hubState.corchoStatusTimer = null;
    }
    const dotClass = tone === 'error'
      ? 'gy-cork-live-dot is-error'
      : (tone === 'syncing' ? 'gy-cork-live-dot is-syncing' : 'gy-cork-live-dot');
    pill.innerHTML = `<span class="${dotClass}"></span><span>${esc(text)}</span>`;
    if (revertMs > 0) {
      hubState.corchoStatusTimer = setTimeout(() => {
        hubState.corchoStatusTimer = null;
        const defaultLabel = hubState.corchoRealtimeStatus === 'live'
          ? 'En vivo · Corcho común'
          : 'Corcho común';
        setCorchoHudStatus(defaultLabel, 'live', 0);
      }, revertMs);
    }
  }

  function updateCorchoHeaderCount() {
    const containerId = hubState.corchoContainerId;
    if (!containerId) return;
    const el = document.getElementById(`${containerId}-count`);
    if (!el) return;
    const n = hubState.corchoNotas.length;
    el.textContent = `Corcho de la Comunidad · ${n} ${n === 1 ? 'nota' : 'notas'}`;
  }

  function buildSingleCorkNoteHtml(n, idx, uid) {
    const paper = PAPER_STYLES[n.color_papel] || PAPER_STYLES.crema;
    const pin = PIN_STYLES[n.color_chincheta] || PIN_STYLES.terracota;
    const isPolaroid = isSafeCorchoImageUrl(n.imagen_url);
    const leftPx = noteLeftPx(n.pos_x);
    const topPx = noteTopPx(n.pos_y);
    const rot = Number(n.rotacion || 0);
    // Corcho común: cualquier usuario autenticado puede mover cualquier nota
    const canMove = Boolean(uid);
    const pinGrad = `radial-gradient(circle at 35% 30%, ${pin.top}, ${pin.base})`;

    return `
      <div class="gy-cork-note ${isPolaroid ? 'is-polaroid' : ''}"
           data-note-id="${esc(n.id)}"
           data-can-move="${canMove ? '1' : '0'}"
           onclick="if(this.dataset.justDragged==='1') return; GENComunidad.abrirDetalleNotaCorcho('${esc(n.id)}')"
           style="left:${leftPx}px;top:${topPx}px;background:${isPolaroid ? '#FFFFFF' : paper.bg};border:1px solid ${isPolaroid ? 'rgba(60,42,33,0.16)' : paper.border};color:${paper.text};transform:rotate(${rot}deg);z-index:${10 + idx};">
        <div class="gy-cork-pin" style="background:${pinGrad};"></div>
        ${hubState.isAdmin ? `<button type="button" class="gy-cork-note-del" title="Eliminar post-it (Moderación)" aria-label="Eliminar post-it" onclick="event.stopPropagation(); GENComunidad.eliminarNotaCorcho('${esc(n.id)}')">✕</button>` : ''}
        ${isPolaroid ? `
          <div style="width:100%;aspect-ratio:4/3;border-radius:3px;overflow:hidden;background:#f3ede3;margin-bottom:9px;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.06);">
            <img src="${esc(n.imagen_url)}" alt="Foto en el corcho" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;">
          </div>` : ''}
        ${n.texto ? `
          <p style="margin:0 0 10px 0;font-size:${isPolaroid ? '12.5px' : '13.5px'};line-height:1.45;font-family:Georgia,'Times New Roman',serif;color:${paper.text};word-break:break-word;display:-webkit-box;-webkit-line-clamp:${isPolaroid ? '4' : '6'};-webkit-box-orient:vertical;overflow:hidden;">
            ${esc(n.texto)}
          </p>` : ''}
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:7px;border-top:1px dashed ${isPolaroid ? 'rgba(60,42,33,0.14)' : paper.border};">
          <div style="display:flex;align-items:center;gap:6px;min-width:0;">
            ${renderAvatarCircle(n.autor_inicial, n.autor_publico, 22)}
            <span style="font-size:10.5px;font-weight:800;color:${paper.text};opacity:0.86;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">${esc(n.autor_publico)}</span>
          </div>
          <span style="font-size:9.5px;color:${paper.text};opacity:0.55;white-space:nowrap;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">${esc(relativeTimeEs(n.created_at))}</span>
        </div>
        ${!isPolaroid ? '<div class="gy-cork-note-corner"></div>' : ''}
      </div>
    `;
  }

  function buildEmptyCorkPlaceholderHtml() {
    return `
      <div class="gy-cork-note" data-empty-placeholder="1" onclick="GENComunidad.abrirModalNuevaNotaCorcho()"
           style="left:650px;top:350px;width:260px;background:#FFFBF0;border:1px solid #E8D9B8;color:#3C2A21;transform:rotate(-2deg);z-index:20;">
        <div class="gy-cork-pin" style="background:radial-gradient(circle at 35% 30%, #999463, #4E4B2B);"></div>
        <div style="text-align:center;margin-bottom:8px;">
          <img src="img/logo1.webp" alt="GEN Yoga" style="height:30px;width:auto;margin:0 auto;filter:brightness(0);opacity:0.8;">
        </div>
        <p style="margin:0 0 8px 0;font-size:14px;line-height:1.5;font-family:Georgia,serif;text-align:center;font-weight:700;">
          ¡Estrena el Corcho de la Comunidad!
        </p>
        <p style="margin:0;font-size:12px;line-height:1.45;text-align:center;opacity:0.8;">
          Pulsa <strong>"+ Pegar nota"</strong> para colgar un mensaje, recomendación o foto de tu práctica con una chincheta.
        </p>
        <div class="gy-cork-note-corner"></div>
      </div>
    `;
  }

  function reconcileCorkStageInPlace() {
    const containerId = hubState.corchoContainerId;
    if (!containerId) return;
    const vp = document.getElementById(`${containerId}-vp`);
    const stage = vp?.querySelector('.gy-cork-stage');
    if (!stage) return;

    const uid = getHubUserId();
    hubState.corchoNotas = sortCorkNotes(hubState.corchoNotas);
    updateCorchoHeaderCount();

    if (hubState.corchoNotas.length === 0) {
      stage.innerHTML = buildEmptyCorkPlaceholderHtml();
      return;
    }

    const emptyEl = stage.querySelector('[data-empty-placeholder="1"]');
    if (emptyEl) emptyEl.remove();

    const validIds = new Set(hubState.corchoNotas.map((n) => String(n.id)));
    stage.querySelectorAll('.gy-cork-note[data-note-id]').forEach((el) => {
      if (!validIds.has(el.dataset.noteId)) {
        el.remove();
      }
    });

    hubState.corchoNotas.forEach((n, idx) => {
      const idStr = String(n.id);
      const existing = stage.querySelector(`.gy-cork-note[data-note-id="${idStr}"]`);
      if (existing) {
        if (hubState.corchoDraggingId !== idStr) {
          existing.style.left = `${noteLeftPx(n.pos_x)}px`;
          existing.style.top = `${noteTopPx(n.pos_y)}px`;
          existing.style.zIndex = String(10 + idx);
        }
      } else {
        const tmp = document.createElement('div');
        tmp.innerHTML = buildSingleCorkNoteHtml(n, idx, uid).trim();
        const node = tmp.firstElementChild;
        if (node) stage.appendChild(node);
      }
    });
  }

  function applyRealtimeCorchoEvent(payload) {
    if (!payload) return;
    const evType = payload.eventType;
    if (evType === 'INSERT' && payload.new) {
      const incoming = payload.new;
      const idx = hubState.corchoNotas.findIndex((x) => x.id === incoming.id);
      if (idx >= 0) hubState.corchoNotas[idx] = { ...hubState.corchoNotas[idx], ...incoming };
      else hubState.corchoNotas.push(incoming);
      reconcileCorkStageInPlace();
      setCorchoHudStatus('Nueva nota en el corcho', 'live', 2200);
    } else if (evType === 'UPDATE' && payload.new) {
      const incoming = payload.new;
      const idx = hubState.corchoNotas.findIndex((x) => x.id === incoming.id);
      if (idx >= 0) hubState.corchoNotas[idx] = { ...hubState.corchoNotas[idx], ...incoming };
      else hubState.corchoNotas.push(incoming);
      reconcileCorkStageInPlace();
      if (hubState.corchoDraggingId !== incoming.id) {
        setCorchoHudStatus('Corcho actualizado en vivo', 'live', 1800);
      }
    } else if (evType === 'DELETE' && payload.old?.id) {
      const delId = payload.old.id;
      hubState.corchoNotas = hubState.corchoNotas.filter((x) => x.id !== delId);
      reconcileCorkStageInPlace();
      setCorchoHudStatus('Corcho actualizado en vivo', 'live', 1800);
    }
  }

  async function syncCorchoSilent(showFeedback = false) {
    const supa = getHubClient();
    const targetId = hubState.corchoContainerId;
    if (!supa || !targetId) return;
    const vp = document.getElementById(`${targetId}-vp`);
    if (!vp) return;
    if (showFeedback) setCorchoHudStatus('Actualizando corcho…', 'syncing', 0);
    try {
      const { data, error } = await supa
        .from('comunidad_corcho_notas')
        .select(CORK_SELECT_FIELDS)
        .order('updated_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      hubState.corchoNotas = sortCorkNotes(Array.isArray(data) ? data : []);
      reconcileCorkStageInPlace();
      if (showFeedback) setCorchoHudStatus('Corcho sincronizado ✓', 'live', 1800);
    } catch (err) {
      console.warn('Error sincronizando corcho:', err);
      if (showFeedback) setCorchoHudStatus('Error al sincronizar', 'error', 2600);
    }
  }

  function suscribirCorchoRealtime(supa) {
    if (!supa || typeof supa.channel !== 'function') return;
    if (hubState.corchoChannel) {
      try {
        void supa.removeChannel(hubState.corchoChannel);
      } catch (_) {}
      hubState.corchoChannel = null;
    }

    const ch = supa
      .channel(`gy-corcho-comun-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comunidad_corcho_notas' },
        (payload) => applyRealtimeCorchoEvent(payload),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          hubState.corchoRealtimeStatus = 'live';
          setCorchoHudStatus('En vivo · Corcho común', 'live', 0);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          hubState.corchoRealtimeStatus = 'syncing';
          setCorchoHudStatus('Reconectando…', 'syncing', 0);
        }
      });

    hubState.corchoChannel = ch;

    if (!hubState.corchoVisibilityBound) {
      hubState.corchoVisibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && hubState.corchoContainerId) {
          const vp = document.getElementById(`${hubState.corchoContainerId}-vp`);
          if (vp && vp.offsetParent !== null) {
            void syncCorchoSilent(false);
          }
        }
      });
    }
  }

  function bindCorkPanAndDrag(viewportId) {
    const vp = document.getElementById(viewportId);
    if (!vp || vp.dataset.bound === '1') return;
    vp.dataset.bound = '1';

    let mode = null; // 'pan' | 'drag-note'
    let activePointerId = null;
    let pointerCaptured = false;
    let startClientX = 0;
    let startClientY = 0;
    let startPanX = 0;
    let startPanY = 0;
    let moved = false;
    let dragNoteEl = null;
    let dragNoteId = null;
    let dragStartLeft = 0;
    let dragStartTop = 0;
    let dragPrevPosX = 50;
    let dragPrevPosY = 50;

    const minLeftPx = (CORK_MIN_X / 100) * CORK_STAGE_W;
    const maxLeftPx = (CORK_MAX_X / 100) * CORK_STAGE_W;
    const minTopPx = (CORK_MIN_Y / 100) * CORK_STAGE_H;
    const maxTopPx = (CORK_MAX_Y / 100) * CORK_STAGE_H;

    vp.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      if (ev.target.closest('.gy-cork-hud, .gy-cork-note-del')) return;
      const noteEl = ev.target.closest('.gy-cork-note');
      activePointerId = ev.pointerId;
      pointerCaptured = false;
      startClientX = ev.clientX;
      startClientY = ev.clientY;
      moved = false;

      if (noteEl && noteEl.dataset.canMove === '1' && noteEl.dataset.noteId) {
        mode = 'drag-note';
        dragNoteEl = noteEl;
        dragNoteId = noteEl.dataset.noteId;
        dragStartLeft = parseFloat(noteEl.style.left) || 0;
        dragStartTop = parseFloat(noteEl.style.top) || 0;
        const localNote = hubState.corchoNotas.find((n) => n.id === dragNoteId);
        dragPrevPosX = Number(localNote?.pos_x ?? ((dragStartLeft / CORK_STAGE_W) * 100));
        dragPrevPosY = Number(localNote?.pos_y ?? ((dragStartTop / CORK_STAGE_H) * 100));
      } else {
        mode = 'pan';
        startPanX = hubState.corchoPanX;
        startPanY = hubState.corchoPanY;
      }
    });

    vp.addEventListener('pointermove', (ev) => {
      if (!mode || ev.pointerId !== activePointerId) return;
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      if (!moved && Math.hypot(dx, dy) > 6) {
        moved = true;
        if (!pointerCaptured) {
          try {
            vp.setPointerCapture?.(ev.pointerId);
            pointerCaptured = true;
          } catch (_) {}
        }
        if (mode === 'drag-note' && dragNoteEl && dragNoteId) {
          hubState.corchoDraggingId = dragNoteId;
          dragNoteEl.classList.add('is-dragging');
        }
      }
      if (!moved) return;

      if (mode === 'pan') {
        const vw = vp.clientWidth || 360;
        const vh = vp.clientHeight || 460;
        const sw = CORK_STAGE_W * hubState.corchoZoom;
        const sh = CORK_STAGE_H * hubState.corchoZoom;
        const minX = Math.min(80, vw - sw - 80);
        const maxX = Math.max(80, (vw - sw) / 2 + 120);
        const minY = Math.min(80, vh - sh - 80);
        const maxY = Math.max(80, (vh - sh) / 2 + 120);
        hubState.corchoPanX = Math.max(minX, Math.min(maxX, startPanX + dx));
        hubState.corchoPanY = Math.max(minY, Math.min(maxY, startPanY + dy));
        applyCorkTransform(viewportId);
      } else if (mode === 'drag-note' && dragNoteEl) {
        const newLeft = Math.max(minLeftPx, Math.min(maxLeftPx, dragStartLeft + dx / hubState.corchoZoom));
        const newTop = Math.max(minTopPx, Math.min(maxTopPx, dragStartTop + dy / hubState.corchoZoom));
        dragNoteEl.style.left = `${Math.round(newLeft)}px`;
        dragNoteEl.style.top = `${Math.round(newTop)}px`;
      }
    });

    const finishPointer = async (ev) => {
      if (!mode) return;
      if (ev && activePointerId !== null && ev.pointerId !== activePointerId) return;

      const isCanceled = ev && ev.type === 'pointercancel';
      const prevMode = mode;
      const wasMoved = moved;
      const noteEl = dragNoteEl;
      const noteId = dragNoteId;
      const prevX = dragPrevPosX;
      const prevY = dragPrevPosY;
      const pid = activePointerId;

      mode = null;
      activePointerId = null;
      dragNoteEl = null;
      dragNoteId = null;

      if (pointerCaptured && pid !== null) {
        try { vp.releasePointerCapture?.(pid); } catch (_) {}
      }
      pointerCaptured = false;

      if (noteEl) noteEl.classList.remove('is-dragging');
      if (hubState.corchoDraggingId === noteId) hubState.corchoDraggingId = null;

      if (isCanceled && prevMode === 'drag-note' && noteEl) {
        noteEl.style.left = `${noteLeftPx(prevX)}px`;
        noteEl.style.top = `${noteTopPx(prevY)}px`;
        return;
      }

      if (prevMode === 'drag-note' && noteEl && noteId && wasMoved) {
        noteEl.dataset.justDragged = '1';
        setTimeout(() => { delete noteEl.dataset.justDragged; }, 260);

        const rawPosX = (parseFloat(noteEl.style.left) / CORK_STAGE_W) * 100;
        const rawPosY = (parseFloat(noteEl.style.top) / CORK_STAGE_H) * 100;
        const clamped = clampCorkCoords(rawPosX, rawPosY);

        // Ajustar al píxel exacto que se guardará para que no haya salto al recargar
        noteEl.style.left = `${noteLeftPx(clamped.pos_x)}px`;
        noteEl.style.top = `${noteTopPx(clamped.pos_y)}px`;

        const localNote = hubState.corchoNotas.find((n) => n.id === noteId);
        if (localNote) {
          localNote.pos_x = clamped.pos_x;
          localNote.pos_y = clamped.pos_y;
          localNote.updated_at = new Date().toISOString();
          reconcileCorkStageInPlace();
        }

        const supa = getHubClient();
        if (!supa) return;
        setCorchoHudStatus('Guardando posición…', 'syncing', 0);

        try {
          const { data, error } = await supa.rpc('mover_nota_corcho', {
            p_nota_id: noteId,
            p_pos_x: clamped.pos_x,
            p_pos_y: clamped.pos_y,
          });
          if (error) throw error;
          const savedRow = Array.isArray(data) ? data[0] : data;
          if (!savedRow || !savedRow.id) {
            throw new Error('No se confirmó el guardado de coordenadas.');
          }
          if (localNote) {
            localNote.pos_x = Number(savedRow.pos_x);
            localNote.pos_y = Number(savedRow.pos_y);
            localNote.updated_at = savedRow.updated_at || localNote.updated_at;
            reconcileCorkStageInPlace();
          }
          setCorchoHudStatus('Posición guardada ✓', 'live', 1800);
        } catch (err) {
          console.error('Error guardando coordenadas de la nota en el corcho:', err);
          if (localNote) {
            localNote.pos_x = prevX;
            localNote.pos_y = prevY;
            reconcileCorkStageInPlace();
          } else {
            noteEl.style.left = `${noteLeftPx(prevX)}px`;
            noteEl.style.top = `${noteTopPx(prevY)}px`;
          }
          setCorchoHudStatus('Error al guardar posición', 'error', 2800);
        }
      }
    };

    vp.addEventListener('pointerup', finishPointer);
    vp.addEventListener('pointercancel', finishPointer);
  }

  function renderCorchoBoard(containerId) {
    ensureCorchoStyles();
    const host = document.getElementById(containerId);
    if (!host) return;
    hubState.corchoContainerId = containerId;
    const vpId = `${containerId}-vp`;
    const uid = getHubUserId();

    hubState.corchoNotas = sortCorkNotes(hubState.corchoNotas);

    const notesHtml = hubState.corchoNotas.length > 0
      ? hubState.corchoNotas.map((n, idx) => buildSingleCorkNoteHtml(n, idx, uid)).join('')
      : buildEmptyCorkPlaceholderHtml();

    host.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
        <div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <div id="${containerId}-count" style="font-size:13px;font-weight:800;color:#3C2A21;">Corcho de la Comunidad · ${hubState.corchoNotas.length} ${hubState.corchoNotas.length === 1 ? 'nota' : 'notas'}</div>
            ${hubState.isAdmin ? `<span style="font-size:10px;font-weight:900;padding:2px 8px;border-radius:999px;background:#fff1f2;color:#be123c;border:1px solid #fecdd3;">🛡️ Modo moderación</span>` : ''}
          </div>
          <div style="font-size:11px;color:#5a3b30;opacity:0.76;">${hubState.isAdmin ? 'Corcho común en vivo: puedes pegar notas, mover cualquier post-it y borrar cualquiera pulsando ✕ o desde su detalle.' : 'Corcho común en vivo: todos vemos todas las notas. Arrastra cualquier post-it para dejarlo donde quieras o tócalo para leerlo.'}</div>
        </div>
        <button type="button" onclick="GENComunidad.abrirModalNuevaNotaCorcho()"
          style="display:inline-flex;align-items:center;gap:7px;padding:10px 18px;border-radius:14px;border:none;background:linear-gradient(135deg,#6F6A44,#4E342E);color:#fff;font-size:12.5px;font-weight:800;letter-spacing:0.03em;box-shadow:0 6px 16px rgba(78,52,46,0.25);cursor:pointer;">
          📌 + Pegar nota o foto
        </button>
      </div>

      <div class="gy-cork-frame">
        <div id="${vpId}" class="gy-cork-viewport">
          <!-- Placa decorativa grabada en la parte superior del corcho -->
          <div class="gy-cork-hud" style="top:12px;left:12px;pointer-events:none;background:rgba(250,247,242,0.92);color:#3C2A21;border-color:rgba(60,42,33,0.16);padding:5px 12px;">
            <span style="font-size:10px;font-weight:900;letter-spacing:0.14em;text-transform:uppercase;">CORCHO GEN YOGA</span>
          </div>

          <!-- Estado en vivo / guardado -->
          <div id="${containerId}-status-pill" class="gy-cork-hud" style="top:12px;right:12px;pointer-events:none;padding:5px 11px;font-size:10.5px;font-weight:800;gap:7px;">
            <span class="gy-cork-live-dot ${hubState.corchoRealtimeStatus === 'live' ? '' : 'is-syncing'}"></span>
            <span>${hubState.corchoRealtimeStatus === 'live' ? 'En vivo · Corcho común' : 'Conectando…'}</span>
          </div>

          <!-- Controles de Zoom, Centrado y Refresco -->
          <div class="gy-cork-hud" style="bottom:12px;right:12px;">
            <button type="button" onclick="GENComunidad.zoomCorcho('${vpId}', -0.15)" aria-label="Alejar">−</button>
            <span id="${vpId}-zoom-lbl" style="font-size:11px;font-weight:800;min-width:40px;text-align:center;">100%</span>
            <button type="button" onclick="GENComunidad.zoomCorcho('${vpId}', 0.15)" aria-label="Acercar">+</button>
            <button type="button" onclick="GENComunidad.centrarCorcho('${vpId}')">Centrar</button>
            <button type="button" onclick="GENComunidad.refrescarCorcho()" aria-label="Actualizar corcho" title="Actualizar corcho">↻</button>
          </div>

          <div class="gy-cork-stage">
            ${notesHtml}
          </div>
        </div>
      </div>
    `;

    bindCorkPanAndDrag(vpId);
    centerCorkViewport(vpId);
  }

  async function cargarCorcho(containerId, ctx) {
    if (ctx && typeof ctx === 'object') {
      if (ctx.client) hubState.supa = ctx.client;
      if (ctx.userId) hubState.userId = ctx.userId;
      if (typeof ctx.isAdmin === 'boolean') hubState.isAdmin = ctx.isAdmin;
    }
    const supa = getHubClient();
    const targetId = containerId || hubState.corchoContainerId;
    const host = document.getElementById(targetId);
    if (!supa || !host) return;
    hubState.corchoContainerId = targetId;

    host.innerHTML = `<div style="padding:36px;text-align:center;font-size:12px;color:#5a3b30;opacity:.65;">Preparando el corcho de la comunidad…</div>`;
    try {
      const { data, error } = await supa
        .from('comunidad_corcho_notas')
        .select(CORK_SELECT_FIELDS)
        .order('updated_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      hubState.corchoNotas = sortCorkNotes(Array.isArray(data) ? data : []);
      renderCorchoBoard(targetId);
      suscribirCorchoRealtime(supa);
    } catch (err) {
      console.error('Error cargando corcho:', err);
      host.innerHTML = `<div style="padding:28px;text-align:center;font-size:12px;color:#b91c1c;">No se pudo cargar el corcho (${esc(err?.message || 'error')}).</div>`;
    }
  }

  function ensureComunidadModalOverlay() {
    let el = document.getElementById('gy-comunidad-modal-overlay');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'gy-comunidad-modal-overlay';
    el.className = 'gy-native-overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.style.cssText = 'display:none;position:fixed;inset:0;z-index:145000;background:rgba(28,18,12,0.75);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);align-items:center;justify-content:center;padding:max(calc(var(--gy-notch-shield-height, 0px) + 14px), 16px) 14px max(env(safe-area-inset-bottom, 0px), 16px);overflow-y:auto;';
    el.addEventListener('click', (ev) => {
      if (ev.target === el) el.style.display = 'none';
    });
    document.body.appendChild(el);
    return el;
  }

  function abrirDetalleNotaCorcho(noteId) {
    const n = hubState.corchoNotas.find((x) => x.id === noteId);
    if (!n) return;
    const paper = PAPER_STYLES[n.color_papel] || PAPER_STYLES.crema;
    const pin = PIN_STYLES[n.color_chincheta] || PIN_STYLES.terracota;
    const uid = getHubUserId();
    const canDelete = (uid && n.user_id === uid) || hubState.isAdmin;
    const overlay = ensureComunidadModalOverlay();
    overlay.innerHTML = `
      <div style="background:${n.imagen_url ? '#FFFFFF' : paper.bg};border:1.5px solid ${paper.border};border-radius:24px;max-width:460px;width:100%;max-height:88dvh;overflow-y:auto;padding:24px 20px 20px;position:relative;box-shadow:0 24px 60px rgba(0,0,0,0.4);color:${paper.text};">
        <div style="width:20px;height:20px;border-radius:999px;margin:0 auto 14px;background:radial-gradient(circle at 35% 30%, ${pin.top}, ${pin.base});box-shadow:0 4px 8px rgba(0,0,0,0.35);"></div>
        <button type="button" onclick="document.getElementById('gy-comunidad-modal-overlay').style.display='none'" aria-label="Cerrar"
          style="position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:999px;border:1px solid rgba(60,42,33,0.16);background:rgba(255,255,255,0.85);color:#3C2A21;font-weight:800;cursor:pointer;">✕</button>
        ${isSafeCorchoImageUrl(n.imagen_url) ? `
          <div style="margin-bottom:14px;border-radius:14px;overflow:hidden;background:#f5f0e6;border:1px solid rgba(60,42,33,0.1);">
            <img src="${esc(n.imagen_url)}" alt="Foto en el corcho" style="width:100%;max-height:360px;object-fit:contain;display:block;margin:0 auto;">
          </div>` : ''}
        ${n.texto ? `
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.62;color:${paper.text};white-space:pre-wrap;word-break:break-word;margin-bottom:16px;">${esc(n.texto)}</div>` : ''}
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:12px;border-top:1px solid rgba(60,42,33,0.12);">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            ${renderAvatarCircle(n.autor_inicial, n.autor_publico, 32)}
            <div style="min-width:0;">
              <div style="font-size:12.5px;font-weight:800;color:#3C2A21;">${esc(n.autor_publico)}</div>
              <div style="font-size:10.5px;color:#5a3b30;opacity:0.65;">${esc(formatDateTimeEs(n.created_at))}</div>
            </div>
          </div>
          ${canDelete ? `
            <button type="button" onclick="GENComunidad.eliminarNotaCorcho('${esc(n.id)}')"
              style="padding:8px 12px;border-radius:10px;border:1px solid #fecdd3;background:#fff1f2;color:#be123c;font-size:11.5px;font-weight:800;cursor:pointer;">
              Quitar nota
            </button>` : ''}
        </div>
      </div>
    `;
    overlay.style.display = 'flex';
  }

  function abrirModalNuevaNotaCorcho() {
    const overlay = ensureComunidadModalOverlay();
    let selectedPaper = 'crema';
    let selectedPin = 'terracota';
    let selectedFile = null;

    const paperBtns = Object.entries(PAPER_STYLES)
      .map(([k, v]) => `
        <button type="button" data-pick-paper="${k}" style="flex:1;min-width:42px;height:36px;border-radius:10px;background:${v.bg};border:2px solid ${k === selectedPaper ? '#3C2A21' : v.border};cursor:pointer;font-size:10px;font-weight:800;color:${v.text};" title="${v.label}">${v.label.slice(0, 3)}</button>
      `)
      .join('');

    const pinBtns = Object.entries(PIN_STYLES)
      .map(([k, v]) => `
        <button type="button" data-pick-pin="${k}" style="width:28px;height:28px;border-radius:999px;background:radial-gradient(circle at 35% 30%, ${v.top}, ${v.base});border:${k === selectedPin ? '2.5px solid #26160C' : '2px solid transparent'};cursor:pointer;box-shadow:0 2px 5px rgba(0,0,0,0.25);" title="${v.label}" aria-label="Chincheta ${v.label}"></button>
      `)
      .join('');

    overlay.innerHTML = `
      <div style="background:#FFFDF8;border-radius:24px;max-width:460px;width:100%;max-height:90dvh;overflow-y:auto;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.42);border:1.5px solid rgba(78,52,46,0.16);color:#3C2A21;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;">
          <div>
            <div style="font-size:16px;font-weight:900;color:#3C2A21;">📌 Pegar nota en el corcho</div>
            <div style="font-size:11px;color:#5a3b30;opacity:.75;">Solo aparecerá tu nombre y primer apellido.</div>
          </div>
          <button type="button" onclick="document.getElementById('gy-comunidad-modal-overlay').style.display='none'" aria-label="Cerrar"
            style="width:34px;height:34px;border-radius:999px;border:1px solid rgba(60,42,33,0.15);background:#f5efe6;color:#3C2A21;font-weight:800;cursor:pointer;">✕</button>
        </div>

        <form id="gy-corcho-new-form" style="display:flex;flex-direction:column;gap:12px;">
          <div>
            <label style="display:block;font-size:11px;font-weight:800;margin-bottom:5px;">Color del papelito</label>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">${paperBtns}</div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <span style="font-size:11px;font-weight:800;">Color de la chincheta</span>
            <div style="display:flex;gap:8px;">${pinBtns}</div>
          </div>

          <div>
            <label for="gy-corcho-texto" style="display:block;font-size:11px;font-weight:800;margin-bottom:4px;">Tu mensaje</label>
            <textarea id="gy-corcho-texto" rows="4" maxlength="380" placeholder="Comparte una frase, recomendación, saludo o comentario con la comunidad…"
              style="width:100%;box-sizing:border-box;padding:11px 12px;border-radius:14px;border:1.5px solid #E8D9B8;background:#FFFBF0;font-family:Georgia,serif;font-size:14px;color:#3C2A21;resize:vertical;"></textarea>
          </div>

          <div style="border:1.5px dashed rgba(78,52,46,0.22);border-radius:14px;padding:11px;background:#FAF7F2;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <label for="gy-corcho-file" style="display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:10px;background:#fff;border:1px solid rgba(78,52,46,0.2);font-size:12px;font-weight:800;color:#3C2A21;cursor:pointer;">
                📷 Adjuntar foto (opcional)
              </label>
              <button type="button" id="gy-corcho-clear-img" style="display:none;background:none;border:none;font-size:11px;font-weight:800;color:#be123c;cursor:pointer;text-decoration:underline;">Quitar foto</button>
            </div>
            <input id="gy-corcho-file" type="file" accept="image/*" style="display:none;">
            <div id="gy-corcho-img-preview" style="display:none;margin-top:10px;border-radius:10px;overflow:hidden;max-height:170px;background:#fff;border:1px solid rgba(60,42,33,0.12);"></div>
          </div>

          <div id="gy-corcho-err" style="display:none;font-size:11.5px;font-weight:700;color:#be123c;background:#fff1f2;border:1px solid #fecdd3;padding:8px 10px;border-radius:10px;"></div>

          <button id="gy-corcho-submit" type="submit"
            style="width:100%;min-height:46px;border:none;border-radius:14px;background:linear-gradient(135deg,#6F6A44,#4E342E);color:#fff;font-size:13.5px;font-weight:900;letter-spacing:0.04em;text-transform:uppercase;cursor:pointer;">
            Clavar en el corcho
          </button>
        </form>
      </div>
    `;

    const textarea = document.getElementById('gy-corcho-texto');
    const fileInput = document.getElementById('gy-corcho-file');
    const imgPrev = document.getElementById('gy-corcho-img-preview');
    const clearImgBtn = document.getElementById('gy-corcho-clear-img');
    const errBox = document.getElementById('gy-corcho-err');

    overlay.querySelectorAll('[data-pick-paper]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPaper = btn.getAttribute('data-pick-paper');
        const st = PAPER_STYLES[selectedPaper] || PAPER_STYLES.crema;
        if (textarea) {
          textarea.style.background = st.bg;
          textarea.style.borderColor = st.border;
          textarea.style.color = st.text;
        }
        overlay.querySelectorAll('[data-pick-paper]').forEach((b) => {
          const k = b.getAttribute('data-pick-paper');
          b.style.borderColor = k === selectedPaper ? '#3C2A21' : PAPER_STYLES[k].border;
        });
      });
    });

    overlay.querySelectorAll('[data-pick-pin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPin = btn.getAttribute('data-pick-pin');
        overlay.querySelectorAll('[data-pick-pin]').forEach((b) => {
          b.style.border = b.getAttribute('data-pick-pin') === selectedPin ? '2.5px solid #26160C' : '2px solid transparent';
        });
      });
    });

    let lastPreviewUrl = null;
    fileInput?.addEventListener('change', () => {
      if (lastPreviewUrl) { try { URL.revokeObjectURL(lastPreviewUrl); } catch (_) {} lastPreviewUrl = null; }
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      selectedFile = f;
      lastPreviewUrl = URL.createObjectURL(f);
      if (imgPrev) {
        imgPrev.innerHTML = `<img src="${lastPreviewUrl}" alt="Previsualización" style="width:100%;max-height:165px;object-fit:contain;display:block;">`;
        imgPrev.style.display = 'block';
      }
      if (clearImgBtn) clearImgBtn.style.display = 'inline-block';
    });

    clearImgBtn?.addEventListener('click', () => {
      if (lastPreviewUrl) { try { URL.revokeObjectURL(lastPreviewUrl); } catch (_) {} lastPreviewUrl = null; }
      selectedFile = null;
      if (fileInput) fileInput.value = '';
      if (imgPrev) { imgPrev.innerHTML = ''; imgPrev.style.display = 'none'; }
      clearImgBtn.style.display = 'none';
    });

    document.getElementById('gy-corcho-new-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const supa = getHubClient();
      const uid = getHubUserId();
      const texto = String(textarea?.value || '').trim();
      if (!supa || !uid) return;

      if (!texto && !selectedFile) {
        if (errBox) { errBox.textContent = 'Escribe un mensaje o adjunta una foto para pegar en el corcho.'; errBox.style.display = 'block'; }
        return;
      }

      const submitBtn = document.getElementById('gy-corcho-submit');
      if (errBox) errBox.style.display = 'none';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Subiendo al corcho…'; }

      let imagenPath = null;
      try {
        let imagenUrl = null;

        if (selectedFile) {
          const { blob, ext, contentType } = await compressImageToBlob(selectedFile);
          const unique = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
          imagenPath = `${uid}/${unique}.${ext}`;
          const { error: upErr } = await supa.storage
            .from('comunidad-corcho')
            .upload(imagenPath, blob, { contentType, upsert: false });
          if (upErr) throw upErr;
          const { data: pubUrlData } = supa.storage.from('comunidad-corcho').getPublicUrl(imagenPath);
          imagenUrl = pubUrlData?.publicUrl || null;
        }

        const spot = pickFreeCorkSpot(hubState.corchoNotas);
        const { data: insertedNote, error: insErr } = await supa
          .from('comunidad_corcho_notas')
          .insert({
            user_id: uid,
            texto,
            imagen_url: imagenUrl,
            imagen_path: imagenPath,
            color_papel: selectedPaper,
            color_chincheta: selectedPin,
            pos_x: spot.pos_x,
            pos_y: spot.pos_y,
            rotacion: spot.rotacion,
          })
          .select(CORK_SELECT_FIELDS)
          .single();
        if (insErr) throw insErr;

        if (lastPreviewUrl) { try { URL.revokeObjectURL(lastPreviewUrl); } catch (_) {} lastPreviewUrl = null; }
        overlay.style.display = 'none';
        if (insertedNote) {
          const existsIdx = hubState.corchoNotas.findIndex((x) => x.id === insertedNote.id);
          if (existsIdx >= 0) hubState.corchoNotas[existsIdx] = insertedNote;
          else hubState.corchoNotas.push(insertedNote);
          reconcileCorkStageInPlace();
          setCorchoHudStatus('Nota clavada ✓', 'live', 2000);
        } else {
          await syncCorchoSilent(false);
        }
      } catch (err) {
        if (imagenPath) {
          try { await supa.storage.from('comunidad-corcho').remove([imagenPath]); } catch (_) {}
        }
        console.error('Error publicando en corcho:', err);
        if (errBox) { errBox.textContent = err?.message || 'No se pudo publicar la nota. Inténtalo de nuevo.'; errBox.style.display = 'block'; }
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Clavar en el corcho'; }
      }
    });

    overlay.style.display = 'flex';
  }

  async function confirmarModeracion(titulo, texto, confirmText = 'Sí, eliminar') {
    if (typeof Swal !== 'undefined' && typeof Swal.fire === 'function') {
      const res = await Swal.fire({
        icon: 'warning',
        title: titulo,
        text: texto,
        showCancelButton: true,
        confirmButtonText: confirmText,
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#be123c',
        cancelButtonColor: '#6b7280',
      });
      return Boolean(res.isConfirmed);
    }
    return window.confirm(`${titulo}\n\n${texto}`);
  }

  async function eliminarNotaCorcho(noteId) {
    const supa = getHubClient();
    const note = hubState.corchoNotas.find((n) => n.id === noteId);
    if (!supa || !note) return;
    const ok = await confirmarModeracion(
      '¿Quitar este post-it del corcho?',
      `Se eliminará definitivamente del corcho común para todos los usuarios (autor: ${note.autor_publico || 'Miembro GEN'}).`,
      'Sí, quitar nota',
    );
    if (!ok) return;
    try {
      const { error } = await supa.from('comunidad_corcho_notas').delete().eq('id', noteId);
      if (error) throw error;
      if (note.imagen_path) {
        void supa.storage.from('comunidad-corcho').remove([note.imagen_path]).catch(() => {});
      }
      const overlay = document.getElementById('gy-comunidad-modal-overlay');
      if (overlay) overlay.style.display = 'none';
      hubState.corchoNotas = hubState.corchoNotas.filter((x) => x.id !== noteId);
      reconcileCorkStageInPlace();
      setCorchoHudStatus('Nota retirada ✓', 'live', 1800);
    } catch (err) {
      alert(err?.message || 'No se pudo eliminar la nota.');
    }
  }

  // =========================================================================
  // FORO DE LA COMUNIDAD (Temas + Comentarios · Privacidad Nombre + 1er apellido)
  // =========================================================================
  function renderForo(containerId) {
    const host = document.getElementById(containerId || hubState.foroContainerId);
    if (!host) return;
    hubState.foroContainerId = host.id;
    const uid = getHubUserId();

    // Preservar borrador de respuesta si el usuario está escribiendo cuando entra una actualización en vivo
    const prevReplyEl = document.getElementById('gy-foro-reply-input');
    const prevReplyDraft = prevReplyEl ? prevReplyEl.value : '';
    const prevReplyFocused = prevReplyEl && document.activeElement === prevReplyEl;

    // Vista detalle de un tema abierto
    if (hubState.foroActiveTemaId) {
      const tema = hubState.foroTemas.find((t) => t.id === hubState.foroActiveTemaId);
      if (!tema) {
        hubState.foroActiveTemaId = null;
      } else {
        const canDeleteTema = (uid && tema.user_id === uid) || hubState.isAdmin;
        const commentsHtml = hubState.foroComentarios.length > 0
          ? hubState.foroComentarios
              .map((c) => {
                const canDelC = (uid && c.user_id === uid) || hubState.isAdmin;
                return `
                  <div style="background:#FFFFFF;border:1px solid rgba(78,52,46,0.1);border-radius:16px;padding:13px 15px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        ${renderAvatarCircle(c.autor_inicial, c.autor_publico, 28)}
                        <div style="min-width:0;">
                          <div style="font-size:12px;font-weight:800;color:#3C2A21;">${esc(c.autor_publico)}</div>
                          <div style="font-size:10px;color:#5a3b30;opacity:0.58;">${esc(relativeTimeEs(c.created_at))}</div>
                        </div>
                      </div>
                      ${canDelC ? `<button type="button" onclick="GENComunidad.eliminarComentarioForo('${esc(c.id)}')" style="padding:4px 9px;border-radius:8px;border:1px solid #fecdd3;background:#fff1f2;color:#be123c;font-size:11px;font-weight:800;cursor:pointer;">🗑️ Eliminar</button>` : ''}
                    </div>
                    <div style="font-size:13.5px;line-height:1.58;color:#3C2A21;white-space:pre-wrap;word-break:break-word;">${esc(c.cuerpo)}</div>
                  </div>
                `;
              })
              .join('')
          : `<div style="padding:18px;text-align:center;font-size:12px;color:#5a3b30;opacity:.6;background:rgba(255,255,255,0.6);border-radius:14px;border:1px dashed rgba(78,52,46,0.15);">Aún no hay respuestas. ¡Sé la primera persona en comentar!</div>`;

        host.innerHTML = `
          <div style="max-width:780px;margin:0 auto;display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <button type="button" onclick="GENComunidad.volverListaForo()"
                  style="display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:12px;border:1px solid rgba(78,52,46,0.18);background:#fff;color:#3C2A21;font-size:12px;font-weight:800;cursor:pointer;">
                  ← Volver al foro
                </button>
                <button type="button" onclick="GENComunidad.refrescarForo()" title="Actualizar hilo"
                  style="padding:8px 11px;border-radius:12px;border:1px solid rgba(78,52,46,0.16);background:#fff;color:#3C2A21;font-size:12px;font-weight:800;cursor:pointer;">
                  ↻
                </button>
                ${hubState.isAdmin ? `<span style="font-size:10px;font-weight:900;padding:3px 9px;border-radius:999px;background:#fff1f2;color:#be123c;border:1px solid #fecdd3;">🛡️ Modo moderación</span>` : ''}
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${hubState.isAdmin ? `<button type="button" onclick="GENComunidad.toggleFijarTemaForo('${esc(tema.id)}', ${!tema.fijado})" style="padding:7px 11px;border-radius:10px;border:1px solid rgba(111,106,68,0.3);background:#f5f4ea;color:#5c5834;font-size:11px;font-weight:800;cursor:pointer;">${tema.fijado ? 'Desfijar' : '📌 Fijar arriba'}</button>` : ''}
                ${canDeleteTema ? `<button type="button" onclick="GENComunidad.eliminarTemaForo('${esc(tema.id)}')" style="padding:7px 11px;border-radius:10px;border:1px solid #fecdd3;background:#fff1f2;color:#be123c;font-size:11px;font-weight:800;cursor:pointer;">🗑️ Eliminar tema</button>` : ''}
              </div>
            </div>

            <article style="background:#FFFDF8;border:1.5px solid rgba(111,106,68,0.28);border-radius:20px;padding:20px;box-shadow:0 6px 20px rgba(38,22,12,0.06);">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px;">
                ${tema.fijado ? `<span style="font-size:10px;font-weight:900;padding:2px 9px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;">📌 Fijado</span>` : ''}
                <span style="font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:0.08em;padding:3px 10px;border-radius:999px;background:rgba(111,106,68,0.12);color:#6F6A44;">${esc(tema.categoria || 'General')}</span>
                <span style="font-size:11px;color:#5a3b30;opacity:0.58;">· ${esc(formatDateTimeEs(tema.created_at))}</span>
              </div>
              <h3 style="margin:0 0 12px 0;font-size:20px;line-height:1.28;font-weight:900;color:#3C2A21;">${esc(tema.titulo)}</h3>
              <div style="font-size:14.5px;line-height:1.65;color:#3C2A21;white-space:pre-wrap;word-break:break-word;margin-bottom:16px;">${esc(tema.cuerpo)}</div>
              <div style="display:flex;align-items:center;gap:9px;padding-top:12px;border-top:1px solid rgba(78,52,46,0.1);">
                ${renderAvatarCircle(tema.autor_inicial, tema.autor_publico, 32)}
                <div style="font-size:12.5px;font-weight:800;color:#3C2A21;">${esc(tema.autor_publico)}</div>
              </div>
            </article>

            <div style="font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:0.08em;color:#5a3b30;opacity:.75;padding-left:4px;">
              Respuestas (${hubState.foroComentarios.length})
            </div>

            <div style="display:flex;flex-direction:column;gap:9px;">${commentsHtml}</div>

            <form onsubmit="GENComunidad.enviarComentarioForo(event, '${esc(tema.id)}')" style="background:#FFFDF8;border:1.5px solid rgba(78,52,46,0.16);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;">
              <textarea id="gy-foro-reply-input" rows="3" maxlength="2500" required placeholder="Escribe tu respuesta en el hilo…"
                style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:12px;border:1px solid rgba(78,52,46,0.18);background:#fff;font-size:13.5px;color:#3C2A21;resize:vertical;"></textarea>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span style="font-size:11px;color:#5a3b30;opacity:0.65;">Tu comentario se mostrará solo con tu nombre y primer apellido.</span>
                <button id="gy-foro-reply-btn" type="submit"
                  style="padding:9px 18px;border-radius:12px;border:none;background:#6F6A44;color:#fff;font-size:12.5px;font-weight:800;cursor:pointer;">
                  Enviar respuesta
                </button>
              </div>
            </form>
          </div>
        `;
        if (prevReplyDraft) {
          const nextReplyEl = document.getElementById('gy-foro-reply-input');
          if (nextReplyEl) {
            nextReplyEl.value = prevReplyDraft;
            if (prevReplyFocused) nextReplyEl.focus();
          }
        }
        return;
      }
    }

    // Vista listado de temas
    const q = hubState.foroSearch.trim().toLowerCase();
    const filtered = hubState.foroTemas.filter((t) => {
      if (hubState.foroCategoria !== 'Todos' && t.categoria !== hubState.foroCategoria) return false;
      if (q && !String(t.titulo || '').toLowerCase().includes(q) && !String(t.cuerpo || '').toLowerCase().includes(q)) return false;
      return true;
    });

    const catPills = FORO_CATEGORIES.map((c) => {
      const active = c === hubState.foroCategoria;
      return `<button type="button" onclick="GENComunidad.setForoCategoria('${esc(c)}')" style="padding:6px 12px;border-radius:999px;border:1px solid ${active ? '#4E342E' : 'rgba(78,52,46,0.16)'};background:${active ? '#4E342E' : '#fff'};color:${active ? '#fff' : '#3C2A21'};font-size:11.5px;font-weight:800;white-space:nowrap;cursor:pointer;">${esc(c)}</button>`;
    }).join('');

    const rowsHtml = filtered.length > 0
      ? filtered
          .map((t) => `
            <div onclick="GENComunidad.abrirTemaForo('${esc(t.id)}')"
              style="background:#FFFDF8;border:1px solid ${t.fijado ? 'rgba(180,138,71,0.45)' : 'rgba(78,52,46,0.12)'};border-radius:18px;padding:15px 17px;cursor:pointer;transition:transform .15s, box-shadow .15s;box-shadow:0 3px 10px rgba(38,22,12,0.04);"
              onmouseover="this.style.boxShadow='0 8px 20px rgba(38,22,12,0.1)'" onmouseout="this.style.boxShadow='0 3px 10px rgba(38,22,12,0.04)'">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
                <div style="display:flex;align-items:flex-start;gap:11px;min-width:0;flex:1;">
                  ${renderAvatarCircle(t.autor_inicial, t.autor_publico, 36)}
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:4px;">
                      ${t.fijado ? `<span style="font-size:9.5px;font-weight:900;padding:2px 7px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;">📌 Fijado</span>` : ''}
                      <span style="font-size:9.5px;font-weight:900;text-transform:uppercase;letter-spacing:0.07em;padding:2px 8px;border-radius:999px;background:rgba(111,106,68,0.12);color:#6F6A44;">${esc(t.categoria || 'General')}</span>
                      <span style="font-size:11px;font-weight:700;color:#5a3b30;opacity:0.75;">${esc(t.autor_publico)}</span>
                      <span style="font-size:10.5px;color:#5a3b30;opacity:0.5;">· ${esc(relativeTimeEs(t.ultima_actividad_at || t.created_at))}</span>
                    </div>
                    <div style="font-size:15px;font-weight:900;color:#3C2A21;line-height:1.3;margin-bottom:4px;">${esc(t.titulo)}</div>
                    <div style="font-size:12.5px;color:#5a3b30;opacity:0.78;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${esc(t.cuerpo)}</div>
                  </div>
                </div>
                <div style="flex-shrink:0;text-align:center;background:rgba(111,106,68,0.09);border:1px solid rgba(111,106,68,0.2);border-radius:12px;padding:6px 10px;min-width:52px;">
                  <div style="font-size:14px;font-weight:900;color:#4E342E;line-height:1.1;">${Number(t.respuestas_count || 0)}</div>
                  <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:#6F6A44;">resp.</div>
                </div>
              </div>
              ${hubState.isAdmin ? `
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:6px;margin-top:10px;padding-top:9px;border-top:1px dashed rgba(78,52,46,0.12);" onclick="event.stopPropagation();">
                  <button type="button" onclick="GENComunidad.toggleFijarTemaForo('${esc(t.id)}', ${!t.fijado})"
                    style="padding:5px 10px;border-radius:9px;border:1px solid rgba(111,106,68,0.3);background:#f5f4ea;color:#5c5834;font-size:11px;font-weight:800;cursor:pointer;">
                    ${t.fijado ? 'Desfijar' : '📌 Fijar'}
                  </button>
                  <button type="button" onclick="GENComunidad.eliminarTemaForo('${esc(t.id)}')"
                    style="padding:5px 10px;border-radius:9px;border:1px solid #fecdd3;background:#fff1f2;color:#be123c;font-size:11px;font-weight:800;cursor:pointer;">
                    🗑️ Eliminar tema
                  </button>
                </div>` : ''}
            </div>
          `)
          .join('')
      : `
        <div style="padding:36px 20px;text-align:center;background:#FFFDF8;border-radius:20px;border:1px dashed rgba(78,52,46,0.2);">
          <div style="font-size:26px;margin-bottom:6px;">💬</div>
          <div style="font-size:15px;font-weight:900;color:#3C2A21;">Todavía no hay temas en el foro</div>
          <div style="font-size:12px;color:#5a3b30;opacity:0.7;margin-top:4px;">Abre el primer hilo para charlar, compartir opiniones o proponer ideas a la comunidad.</div>
        </div>
      `;

    host.innerHTML = `
      <div style="max-width:780px;margin:0 auto;display:flex;flex-direction:column;gap:12px;">
        ${hubState.isAdmin ? `
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 13px;border-radius:14px;background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;font-size:11.5px;font-weight:800;">
            <span>🛡️ Modo moderación activo · Puedes participar en el foro, fijar hilos, eliminar temas enteros y borrar cualquier comentario.</span>
          </div>` : ''}
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <input type="search" value="${esc(hubState.foroSearch)}" oninput="GENComunidad.setForoSearch(this.value)"
            placeholder="Buscar temas en el foro…"
            style="flex:1;min-width:190px;padding:10px 14px;border-radius:14px;border:1px solid rgba(78,52,46,0.18);background:#fff;font-size:13px;color:#3C2A21;">
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" onclick="GENComunidad.refrescarForo()" title="Actualizar foro"
              style="padding:10px 12px;border-radius:14px;border:1px solid rgba(78,52,46,0.18);background:#fff;color:#3C2A21;font-size:13px;font-weight:800;cursor:pointer;">
              ↻
            </button>
            <button type="button" onclick="GENComunidad.abrirModalNuevoTemaForo()"
              style="display:inline-flex;align-items:center;gap:6px;padding:10px 18px;border-radius:14px;border:none;background:linear-gradient(135deg,#4E342E,#6F6A44);color:#fff;font-size:12.5px;font-weight:800;box-shadow:0 5px 14px rgba(78,52,46,0.22);cursor:pointer;">
              ✍️ + Nuevo tema
            </button>
          </div>
        </div>

        <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none;">${catPills}</div>

        <div style="display:flex;flex-direction:column;gap:10px;">${rowsHtml}</div>
      </div>
    `;
  }

  async function syncForoSilent() {
    const supa = getHubClient();
    const targetId = hubState.foroContainerId;
    if (!supa || !targetId) return;
    const host = document.getElementById(targetId);
    if (!host) return;
    try {
      const { data, error } = await supa
        .from('comunidad_foro_temas')
        .select('id, user_id, autor_publico, autor_inicial, categoria, titulo, cuerpo, fijado, respuestas_count, ultima_actividad_at, created_at')
        .order('fijado', { ascending: false })
        .order('ultima_actividad_at', { ascending: false })
        .limit(80);
      if (error) throw error;
      hubState.foroTemas = Array.isArray(data) ? data : [];
      if (hubState.foroActiveTemaId) {
        const stillExists = hubState.foroTemas.some((t) => t.id === hubState.foroActiveTemaId);
        if (!stillExists) {
          hubState.foroActiveTemaId = null;
          hubState.foroComentarios = [];
        } else {
          const { data: comms } = await supa
            .from('comunidad_foro_comentarios')
            .select('id, tema_id, user_id, autor_publico, autor_inicial, cuerpo, created_at')
            .eq('tema_id', hubState.foroActiveTemaId)
            .order('created_at', { ascending: true })
            .limit(200);
          if (Array.isArray(comms)) hubState.foroComentarios = comms;
        }
      }
      renderForo(targetId);
    } catch (err) {
      console.warn('Error sincronizando foro:', err);
    }
  }

  function suscribirForoRealtime(supa) {
    if (!supa || typeof supa.channel !== 'function') return;
    if (hubState.foroChannel) {
      try { void supa.removeChannel(hubState.foroChannel); } catch (_) {}
      hubState.foroChannel = null;
    }
    const scheduleSync = () => {
      if (hubState.foroSyncTimer) clearTimeout(hubState.foroSyncTimer);
      hubState.foroSyncTimer = setTimeout(() => {
        hubState.foroSyncTimer = null;
        void syncForoSilent();
      }, 220);
    };
    hubState.foroChannel = supa
      .channel(`gy-foro-comun-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comunidad_foro_temas' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comunidad_foro_comentarios' }, scheduleSync)
      .subscribe();
  }

  async function cargarForo(containerId, ctx) {
    if (ctx && typeof ctx === 'object') {
      if (ctx.client) hubState.supa = ctx.client;
      if (ctx.userId) hubState.userId = ctx.userId;
      if (typeof ctx.isAdmin === 'boolean') hubState.isAdmin = ctx.isAdmin;
    }
    const supa = getHubClient();
    const targetId = containerId || hubState.foroContainerId;
    const host = document.getElementById(targetId);
    if (!supa || !host) return;
    hubState.foroContainerId = targetId;

    host.innerHTML = `<div style="padding:32px;text-align:center;font-size:12px;color:#5a3b30;opacity:.65;">Cargando conversaciones del foro…</div>`;
    try {
      const { data, error } = await supa
        .from('comunidad_foro_temas')
        .select('id, user_id, autor_publico, autor_inicial, categoria, titulo, cuerpo, fijado, respuestas_count, ultima_actividad_at, created_at')
        .order('fijado', { ascending: false })
        .order('ultima_actividad_at', { ascending: false })
        .limit(80);
      if (error) throw error;
      hubState.foroTemas = Array.isArray(data) ? data : [];
      renderForo(targetId);
      suscribirForoRealtime(supa);
    } catch (err) {
      console.error('Error cargando foro:', err);
      host.innerHTML = `<div style="padding:24px;text-align:center;font-size:12px;color:#b91c1c;">No se pudo cargar el foro (${esc(err?.message || 'error')}).</div>`;
    }
  }

  async function abrirTemaForo(temaId) {
    const supa = getHubClient();
    if (!supa || !temaId) return;
    hubState.foroActiveTemaId = temaId;
    hubState.foroComentarios = [];
    renderForo(hubState.foroContainerId);
    try {
      const { data, error } = await supa
        .from('comunidad_foro_comentarios')
        .select('id, tema_id, user_id, autor_publico, autor_inicial, cuerpo, created_at')
        .eq('tema_id', temaId)
        .order('created_at', { ascending: true })
        .limit(200);
      if (error) throw error;
      hubState.foroComentarios = Array.isArray(data) ? data : [];
      renderForo(hubState.foroContainerId);
    } catch (err) {
      console.warn('Error cargando comentarios del hilo:', err);
    }
  }

  function abrirModalNuevoTemaForo() {
    const overlay = ensureComunidadModalOverlay();
    const catOpts = FORO_CATEGORIES.filter((c) => c !== 'Todos')
      .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`)
      .join('');
    overlay.innerHTML = `
      <div style="background:#FFFDF8;border-radius:24px;max-width:500px;width:100%;max-height:90dvh;overflow-y:auto;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.42);border:1.5px solid rgba(78,52,46,0.16);color:#3C2A21;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;">
          <div>
            <div style="font-size:16px;font-weight:900;color:#3C2A21;">✍️ Abrir nuevo tema en el foro</div>
            <div style="font-size:11px;color:#5a3b30;opacity:.75;">Se publicará solo con tu nombre y primer apellido.</div>
          </div>
          <button type="button" onclick="document.getElementById('gy-comunidad-modal-overlay').style.display='none'" aria-label="Cerrar"
            style="width:34px;height:34px;border-radius:999px;border:1px solid rgba(60,42,33,0.15);background:#f5efe6;color:#3C2A21;font-weight:800;cursor:pointer;">✕</button>
        </div>
        <form id="gy-foro-new-form" style="display:flex;flex-direction:column;gap:11px;">
          <div>
            <label for="gy-foro-cat" style="display:block;font-size:11px;font-weight:800;margin-bottom:4px;">Categoría</label>
            <select id="gy-foro-cat" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:12px;border:1px solid rgba(78,52,46,0.2);background:#fff;font-size:13px;color:#3C2A21;">${catOpts}</select>
          </div>
          <div>
            <label for="gy-foro-titulo" style="display:block;font-size:11px;font-weight:800;margin-bottom:4px;">Título del tema *</label>
            <input id="gy-foro-titulo" type="text" required minlength="3" maxlength="160" placeholder="Ej: ¿Qué esterilla recomendáis para Vinyasa?"
              style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:12px;border:1px solid rgba(78,52,46,0.2);background:#fff;font-size:14px;font-weight:700;color:#3C2A21;">
          </div>
          <div>
            <label for="gy-foro-cuerpo" style="display:block;font-size:11px;font-weight:800;margin-bottom:4px;">Mensaje *</label>
            <textarea id="gy-foro-cuerpo" rows="5" required minlength="2" maxlength="4000" placeholder="Cuenta tu idea, duda o comentario para debatir con el resto de alumnos…"
              style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:12px;border:1px solid rgba(78,52,46,0.2);background:#fff;font-size:13.5px;color:#3C2A21;resize:vertical;"></textarea>
          </div>
          <div id="gy-foro-err" style="display:none;font-size:11.5px;font-weight:700;color:#be123c;background:#fff1f2;border:1px solid #fecdd3;padding:8px 10px;border-radius:10px;"></div>
          <button id="gy-foro-submit" type="submit"
            style="width:100%;min-height:46px;border:none;border-radius:14px;background:linear-gradient(135deg,#4E342E,#6F6A44);color:#fff;font-size:13.5px;font-weight:900;text-transform:uppercase;letter-spacing:0.04em;cursor:pointer;">
            Publicar tema
          </button>
        </form>
      </div>
    `;

    document.getElementById('gy-foro-new-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const supa = getHubClient();
      const uid = getHubUserId();
      if (!supa || !uid) return;
      const categoria = document.getElementById('gy-foro-cat')?.value || 'General';
      const titulo = String(document.getElementById('gy-foro-titulo')?.value || '').trim();
      const cuerpo = String(document.getElementById('gy-foro-cuerpo')?.value || '').trim();
      const errBox = document.getElementById('gy-foro-err');
      const btn = document.getElementById('gy-foro-submit');
      if (titulo.length < 3 || cuerpo.length < 2) {
        if (errBox) { errBox.textContent = 'Escribe un título (mín. 3 letras) y un mensaje.'; errBox.style.display = 'block'; }
        return;
      }
      if (btn) { btn.disabled = true; btn.textContent = 'Publicando…'; }
      try {
        const { data, error } = await supa
          .from('comunidad_foro_temas')
          .insert({ user_id: uid, categoria, titulo, cuerpo })
          .select('id')
          .single();
        if (error) throw error;
        overlay.style.display = 'none';
        await cargarForo(hubState.foroContainerId);
        if (data?.id) await abrirTemaForo(data.id);
      } catch (err) {
        if (errBox) { errBox.textContent = err?.message || 'No se pudo publicar el tema.'; errBox.style.display = 'block'; }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Publicar tema'; }
      }
    });

    overlay.style.display = 'flex';
  }

  async function enviarComentarioForo(ev, temaId) {
    if (ev) ev.preventDefault();
    const supa = getHubClient();
    const uid = getHubUserId();
    const input = document.getElementById('gy-foro-reply-input');
    const btn = document.getElementById('gy-foro-reply-btn');
    const cuerpo = String(input?.value || '').trim();
    if (!supa || !uid || !temaId || !cuerpo) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
    try {
      const { error } = await supa
        .from('comunidad_foro_comentarios')
        .insert({ tema_id: temaId, user_id: uid, cuerpo });
      if (error) throw error;
      if (input) input.value = '';
      await syncForoSilent();
      await abrirTemaForo(temaId);
    } catch (err) {
      alert(err?.message || 'No se pudo enviar tu respuesta.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Enviar respuesta'; }
    }
  }

  async function eliminarTemaForo(temaId) {
    const supa = getHubClient();
    if (!supa || !temaId) return;
    const tema = hubState.foroTemas.find((t) => t.id === temaId);
    const ok = await confirmarModeracion(
      '¿Eliminar este tema entero del foro?',
      `Se borrará el post${tema?.titulo ? ` «${tema.titulo}»` : ''} junto con todas sus respuestas para toda la comunidad.`,
      'Sí, eliminar tema',
    );
    if (!ok) return;
    try {
      const { error } = await supa.from('comunidad_foro_temas').delete().eq('id', temaId);
      if (error) throw error;
      if (hubState.foroActiveTemaId === temaId) {
        hubState.foroActiveTemaId = null;
        hubState.foroComentarios = [];
      }
      await syncForoSilent();
    } catch (err) {
      alert(err?.message || 'No se pudo eliminar el tema.');
    }
  }

  async function eliminarComentarioForo(commentId) {
    const supa = getHubClient();
    if (!supa || !commentId) return;
    const ok = await confirmarModeracion(
      '¿Eliminar este comentario?',
      'La respuesta se eliminará definitivamente del hilo para todos los usuarios.',
      'Sí, eliminar comentario',
    );
    if (!ok) return;
    try {
      const { error } = await supa.from('comunidad_foro_comentarios').delete().eq('id', commentId);
      if (error) throw error;
      await syncForoSilent();
    } catch (err) {
      alert(err?.message || 'No se pudo eliminar el comentario.');
    }
  }

  async function toggleFijarTemaForo(temaId, nextFijado) {
    const supa = getHubClient();
    if (!supa || !temaId) return;
    try {
      const { error } = await supa
        .from('comunidad_foro_temas')
        .update({ fijado: Boolean(nextFijado) })
        .eq('id', temaId);
      if (error) throw error;
      await syncForoSilent();
    } catch (err) {
      alert(err?.message || 'No se pudo actualizar.');
    }
  }

  /**
   * Monta el Hub de Comunidad (Notificaciones · Corcho de Comunidad · Foro)
   * dentro de un contenedor cualquiera (profile.html o index.html app móvil).
   */
  async function montarHubAlumno(opts) {
    const o = opts || {};
    hubState.supa = o.client || getClient();
    hubState.userId = o.userId || getActiveUser()?.id || null;
    hubState.isAdmin = Boolean(o.isAdmin);
    const prefix = o.prefix || 'public';
    hubState.hostPrefix = prefix;
    const targetSub = o.subTab || hubState.subTab || 'notificaciones';
    await switchSubTabAlumno(targetSub, prefix);
  }

  async function switchSubTabAlumno(subTab, prefixOverride) {
    const prefix = prefixOverride || hubState.hostPrefix || 'public';
    const valid = ['notificaciones', 'corcho', 'foro'];
    const target = valid.includes(subTab) ? subTab : 'notificaciones';
    hubState.subTab = target;
    hubState.foroActiveTemaId = null;

    valid.forEach((k) => {
      const panel = document.getElementById(`${prefix}-com-panel-${k}`);
      const btn = document.getElementById(`${prefix}-com-tab-${k}`);
      if (panel) {
        panel.classList.toggle('hidden', k !== target);
        panel.style.display = k === target ? '' : 'none';
      }
      if (btn) {
        if (k === target) {
          btn.style.background = '#4E342E';
          btn.style.color = '#FFFFFF';
          btn.style.borderColor = '#4E342E';
        } else {
          btn.style.background = 'rgba(255,255,255,0.85)';
          btn.style.color = '#3C2A21';
          btn.style.borderColor = 'rgba(78,52,46,0.16)';
        }
      }
    });

    if (target === 'notificaciones') {
      await cargarComunidadAlumno(getHubClient(), `${prefix}-comunidad-lista`);
    } else if (target === 'corcho') {
      await cargarCorcho(`${prefix}-com-corcho-host`);
    } else if (target === 'foro') {
      await cargarForo(`${prefix}-com-foro-host`);
    }
  }

  // =========================================================================
  // API pública expuesta en window.GENComunidad
  // =========================================================================
  window.GENComunidad = {
    THEMES,
    initAdmin: async function (ctx) {
      if (ctx && typeof ctx === 'object') {
        if (ctx.client) { state.clientRef = ctx.client; hubState.supa = ctx.client; }
        if (ctx.user) { state.userRef = ctx.user; hubState.userId = ctx.user.id; }
        if (ctx.autorNombre) state.autorNombre = ctx.autorNombre;
        hubState.isAdmin = true;
      }
      syncTemplateControlsFromState();
      updatePublishSummary();
      await Promise.all([
        cargarPlantillasAdmin(),
        cargarDestinatariosAdmin(false),
        cargarHistorialAdmin(),
      ]);
    },
    onFieldChange: function () {
      updatePublishSummary();
    },
    onToggleChannel: function (channel) {
      const isPopup = Boolean(document.getElementById('com-check-popup')?.checked);
      const isEmail = Boolean(document.getElementById('com-check-email')?.checked);
      if (channel === 'popup' && isPopup) state.previewMode = 'popup';
      else if (channel === 'email' && isEmail) {
        state.previewMode = 'email';
        void cargarDestinatariosAdmin(false);
      } else if (!isPopup && !isEmail) {
        state.previewMode = 'feed';
      }
      updatePublishSummary();
    },
    setPreviewMode: function (mode) {
      state.previewMode = ['popup', 'feed', 'email'].includes(mode) ? mode : 'popup';
      renderLivePreview();
    },
    applyPopupTheme: function (themeId) {
      const th = THEMES[themeId];
      if (!th) return;
      state.popupTpl = { ...state.popupTpl, theme: th.id, bgColor: th.bgColor, accentColor: th.accentColor, textColor: th.textColor };
      syncTemplateControlsFromState();
      renderLivePreview();
    },
    updatePopupTpl: function (field, value) {
      state.popupTpl = normalizePopupTpl({ ...state.popupTpl, [field]: value });
      syncTemplateControlsFromState();
      renderLivePreview();
    },
    applyEmailTheme: function (themeId) {
      const th = THEMES[themeId];
      if (!th) return;
      state.emailTpl = { ...state.emailTpl, theme: th.id, bgColor: th.bgColor, accentColor: th.accentColor, textColor: th.textColor };
      syncTemplateControlsFromState();
      renderLivePreview();
    },
    updateEmailTpl: function (field, value) {
      state.emailTpl = normalizeEmailTpl({ ...state.emailTpl, [field]: value });
      syncTemplateControlsFromState();
      renderLivePreview();
    },
    guardarPlantilla: guardarPlantillaPredeterminada,
    filtrarDestinatarios: function (text) {
      state.recipientSearch = String(text || '');
      renderRecipientsList();
    },
    toggleDestinatario: function (email, checked) {
      if (checked) state.selectedEmails.add(email);
      else state.selectedEmails.delete(email);
      renderRecipientsList();
      updatePublishSummary();
    },
    seleccionarTodos: function (soloSuscritos) {
      state.selectedEmails = new Set(
        state.recipients
          .filter((r) => (!soloSuscritos || !r.newsletter_baja))
          .map((r) => r.email),
      );
      renderRecipientsList();
      updatePublishSummary();
    },
    deseleccionarTodos: function () {
      state.selectedEmails.clear();
      renderRecipientsList();
      updatePublishSummary();
    },
    enviarPrueba: enviarCorreoPruebaAdmin,
    publicar: solicitarPublicar,
    togglePopupActivo,
    eliminarPublicacion,
    verPreviewGuardada,
    cargarHistorialAdmin,
    cargarComunidadAlumno,
    verificarPopupsComunidad,
    cerrarPopupActual,
    buildPopupCardHtml,
    buildFeedCardHtml,
    // Fase 2: Hub Alumno (Notificaciones · Corcho 3D · Foro) + Moderación Admin
    montarHubAlumno,
    switchSubTabAlumno,
    cargarCorcho,
    refrescarCorcho: function () {
      void syncCorchoSilent(true);
    },
    zoomCorcho: function (vpId, delta) {
      hubState.corchoZoom = Number(Math.max(0.45, Math.min(1.6, hubState.corchoZoom + delta)).toFixed(2));
      applyCorkTransform(vpId);
    },
    centrarCorcho: centerCorkViewport,
    abrirModalNuevaNotaCorcho,
    abrirDetalleNotaCorcho,
    eliminarNotaCorcho,
    cargarForo,
    refrescarForo: function () {
      void syncForoSilent();
    },
    abrirTemaForo,
    volverListaForo: function () {
      hubState.foroActiveTemaId = null;
      renderForo(hubState.foroContainerId);
    },
    setForoCategoria: function (cat) {
      hubState.foroCategoria = cat || 'Todos';
      renderForo(hubState.foroContainerId);
    },
    setForoSearch: function (txt) {
      hubState.foroSearch = String(txt || '');
      renderForo(hubState.foroContainerId);
    },
    abrirModalNuevoTemaForo,
    enviarComentarioForo,
    eliminarTemaForo,
    eliminarComentarioForo,
    toggleFijarTemaForo,
  };
})();
