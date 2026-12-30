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
              <input type="checkbox" ${checked ? 'checked' : ''} onchange="GENComunidad.toggleDestinatario('${esc(r.email)}', this.checked)"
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
  // API pública expuesta en window.GENComunidad
  // =========================================================================
  window.GENComunidad = {
    THEMES,
    initAdmin: async function (ctx) {
      if (ctx && typeof ctx === 'object') {
        if (ctx.client) state.clientRef = ctx.client;
        if (ctx.user) state.userRef = ctx.user;
        if (ctx.autorNombre) state.autorNombre = ctx.autorNombre;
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
  };
})();
