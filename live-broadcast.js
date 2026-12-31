(function () {
    'use strict';

    // Motor embebido de Clases Online en Directo (1 emisor Estudio -> N receptores Alumnos)
    // Soporta 2 proveedores transparentes desde el mismo UI:
    //   1) 'webrtc_broadcast': 1 emisor -> hasta N alumnos sobre canal privado Supabase Realtime (0 EUR).
    //   2) 'cloudflare_sfu': Cloudflare Realtime SFU (1.000 GB/mes gratis) con proxy seguro en Edge Function.

    const DEFAULT_ICE_SERVERS = [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' }
    ];

    const QUICK_REACTIONS = [
        { id: 'audio_ok', icon: '🔊', label: 'Audio perfecto' },
        { id: 'audio_up', icon: '🔈', label: 'Sube un poco el audio' },
        { id: 'video_blur', icon: '📷', label: 'Imagen borrosa' },
        { id: 'thanks', icon: '🙏', label: '¡Gracias!' }
    ];

    const lbState = {
        active: false,
        mode: null, // 'broadcaster' | 'viewer'
        roomId: null,
        titulo: '',
        hostName: '',
        provider: 'webrtc_broadcast',
        maxViewers: 6,
        channel: null,
        channelName: null,
        iceServers: DEFAULT_ICE_SERVERS,
        peerId: null,
        userId: null,
        userName: '',
        viewerSessionId: null,
        watermarkText: '',
        // Broadcaster
        localStream: null,
        facingMode: 'user',
        micEnabled: true,
        camEnabled: true,
        viewerPeers: new Map(), // viewerPeerId -> { pc, userId, userName, iceQueue: [], state }
        cfBroadcasterPc: null,
        mediaRecorder: null,
        recordedChunks: [],
        isRecordingLocal: false,
        // Viewer
        viewerPc: null,
        viewerIceQueue: [],
        viewerBroadcasterPeerId: null,
        viewerHelloTimer: null,
        viewerConnected: false,
        viewerMuted: false,
        // Timers
        startedAtMs: 0,
        timerInterval: null
    };

    function esc(str) {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(String(str ?? ''));
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getSupa() {
        return window.supabaseClient || (typeof client !== 'undefined' ? client : null);
    }

    function setElText(id, txt) {
        const el = document.getElementById(id);
        if (el) el.textContent = txt;
    }

    function toggleEl(id, show) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('hidden', !show);
    }

    function updateTimerUi() {
        const el = document.getElementById('lb-room-timer');
        if (!el || !lbState.startedAtMs) return;
        const sec = Math.max(0, Math.floor((Date.now() - lbState.startedAtMs) / 1000));
        const mm = String(Math.floor(sec / 60)).padStart(2, '0');
        const ss = String(sec % 60).padStart(2, '0');
        el.textContent = `${mm}:${ss}`;
    }

    function updateViewerCountUi() {
        const count = lbState.viewerPeers.size;
        const badge = document.getElementById('lb-broadcaster-viewers-count');
        if (badge) {
            badge.textContent = `${count} ${count === 1 ? 'alumno' : 'alumnos'}`;
        }
        const limitHint = document.getElementById('lb-broadcaster-limit-hint');
        if (limitHint) {
            limitHint.textContent = lbState.provider === 'cloudflare_sfu'
                ? `Cloudflare SFU · hasta ${lbState.maxViewers} alumnos`
                : `Directo WebRTC · ${count}/${lbState.maxViewers} alumnos`;
        }
    }

    function pushReactionToast(senderName, icon, label) {
        const feed = document.getElementById('lb-reactions-feed');
        if (!feed) return;
        const item = document.createElement('div');
        item.className = 'px-3 py-1.5 rounded-xl bg-black/75 backdrop-blur-md border border-white/15 text-white text-xs font-semibold flex items-center gap-2 shadow-lg';
        item.innerHTML = `<span class="text-base leading-none">${esc(icon)}</span><span class="truncate"><strong class="text-sand">${esc(senderName || 'Alumno')}:</strong> ${esc(label)}</span>`;
        feed.appendChild(item);
        while (feed.children.length > 5) {
            feed.removeChild(feed.firstChild);
        }
        setTimeout(() => {
            try { item.remove(); } catch (_) { }
        }, 9000);
    }

    function updateBroadcasterControlsUi() {
        const micBtn = document.getElementById('lb-btn-mic');
        const micIcon = document.getElementById('lb-icon-mic');
        const camBtn = document.getElementById('lb-btn-cam');
        const camIcon = document.getElementById('lb-icon-cam');
        const recBtn = document.getElementById('lb-btn-rec');
        if (micBtn && micIcon) {
            micBtn.className = lbState.micEnabled
                ? 'w-11 h-11 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer'
                : 'w-11 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition cursor-pointer';
            micIcon.className = lbState.micEnabled ? 'ph-bold ph-microphone text-xl' : 'ph-bold ph-microphone-slash text-xl';
        }
        if (camBtn && camIcon) {
            camBtn.className = lbState.camEnabled
                ? 'w-11 h-11 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer'
                : 'w-11 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition cursor-pointer';
            camIcon.className = lbState.camEnabled ? 'ph-bold ph-video-camera text-xl' : 'ph-bold ph-video-camera-slash text-xl';
        }
        if (recBtn) {
            recBtn.className = lbState.isRecordingLocal
                ? 'px-3 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer animate-pulse'
                : 'px-3 h-11 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer';
            recBtn.innerHTML = lbState.isRecordingLocal
                ? '<i class="ph-fill ph-record text-base"></i> Grabando...'
                : '<i class="ph-bold ph-record text-base"></i> Grabar local';
        }
    }

    function sendSignal(event, payload) {
        if (!lbState.channel) return;
        try {
            lbState.channel.send({
                type: 'broadcast',
                event,
                payload: Object.assign({ from: lbState.peerId }, payload || {})
            });
        } catch (e) {
            console.warn('live-broadcast sendSignal:', e);
        }
    }

    async function tuneSenderBitrate(pc, maxBitrateBps) {
        try {
            const senders = pc.getSenders();
            for (const s of senders) {
                if (s.track && s.track.kind === 'video' && typeof s.getParameters === 'function') {
                    const params = s.getParameters();
                    if (!params.encodings || params.encodings.length === 0) {
                        params.encodings = [{}];
                    }
                    params.encodings[0].maxBitrate = maxBitrateBps;
                    params.encodings[0].maxFramerate = 24;
                    await s.setParameters(params);
                }
            }
        } catch (_) {
            // Opcional según navegador
        }
    }

    // =========================================================================
    // MOTOR EMISOR (1 Estudio -> N Alumnos)
    // =========================================================================

    function closeViewerPeer(viewerPeerId) {
        const entry = lbState.viewerPeers.get(viewerPeerId);
        if (!entry) return;
        try { entry.pc.close(); } catch (_) { }
        lbState.viewerPeers.delete(viewerPeerId);
        updateViewerCountUi();
    }

    async function connectNewViewerP2P(viewerPeerId, userId, userName) {
        if (!lbState.active || lbState.mode !== 'broadcaster' || !lbState.localStream) return;
        if (!viewerPeerId || viewerPeerId === lbState.peerId) return;

        // Si el mismo alumno se reconecta, cerrar su peer anterior
        for (const [pid, info] of lbState.viewerPeers.entries()) {
            if (pid === viewerPeerId || (userId && info.userId && info.userId === userId)) {
                closeViewerPeer(pid);
            }
        }

        if (lbState.viewerPeers.size >= lbState.maxViewers) {
            sendSignal('room_full', { to: viewerPeerId, maxViewers: lbState.maxViewers });
            return;
        }

        const pc = new RTCPeerConnection({ iceServers: lbState.iceServers });
        const entry = { pc, userId: userId || '', userName: userName || 'Alumno', iceQueue: [] };
        lbState.viewerPeers.set(viewerPeerId, entry);
        updateViewerCountUi();

        // Añadir pistas del emisor como sendonly hacia este alumno
        lbState.localStream.getTracks().forEach((track) => {
            pc.addTrack(track, lbState.localStream);
        });

        pc.onicecandidate = (ev) => {
            if (ev.candidate) {
                sendSignal('ice_from_broadcaster', {
                    to: viewerPeerId,
                    candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate
                });
            }
        };

        pc.onconnectionstatechange = () => {
            const st = pc.connectionState;
            if (st === 'failed' || st === 'disconnected' || st === 'closed') {
                setTimeout(() => {
                    const curr = lbState.viewerPeers.get(viewerPeerId);
                    if (curr && (curr.pc.connectionState === 'failed' || curr.pc.connectionState === 'closed' || curr.pc.connectionState === 'disconnected')) {
                        closeViewerPeer(viewerPeerId);
                    }
                }, 4000);
            }
        };

        try {
            const offer = await pc.createOffer({ offerToReceiveAudio: false, offerToReceiveVideo: false });
            await pc.setLocalDescription(offer);
            await tuneSenderBitrate(pc, 900000);
            sendSignal('offer_to_viewer', {
                to: viewerPeerId,
                sdp: offer.sdp,
                hostName: lbState.hostName
            });
        } catch (err) {
            console.warn('Error creando oferta para alumno:', err);
            closeViewerPeer(viewerPeerId);
        }
    }

    async function publishToCloudflareSfu() {
        const supa = getSupa();
        if (!supa || !lbState.localStream) return;
        const pc = new RTCPeerConnection({ iceServers: lbState.iceServers });
        lbState.cfBroadcasterPc = pc;
        const tracksMeta = [];
        lbState.localStream.getTracks().forEach((track, idx) => {
            const transceiver = pc.addTransceiver(track, { direction: 'sendonly' });
            tracksMeta.push({
                location: 'local',
                mid: transceiver.mid || String(idx),
                trackName: `genyoga-${track.kind}-${idx}`
            });
        });
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        // Asegurar mids resueltos tras setLocalDescription
        const transceivers = pc.getTransceivers();
        const resolvedTracks = transceivers.map((tr, idx) => ({
            location: 'local',
            mid: tr.mid,
            trackName: `genyoga-${tr.sender.track?.kind || 'media'}-${idx}`
        }));

        const { data, error } = await supa.functions.invoke('live-class-session', {
            body: {
                action: 'cf_sfu_publish',
                room_id: lbState.roomId,
                sdp: pc.localDescription.sdp,
                tracks: resolvedTracks
            }
        });
        if (error || !data?.ok || !data?.sessionDescription) {
            throw new Error(data?.error || error?.message || 'Error publicando en Cloudflare Realtime SFU.');
        }
        await pc.setRemoteDescription(new RTCSessionDescription(data.sessionDescription));
        sendSignal('sfu_ready', { hostName: lbState.hostName });
    }

    async function startBroadcasterFlow(sessionData) {
        lbState.mode = 'broadcaster';
        lbState.roomId = sessionData.room_id;
        lbState.titulo = sessionData.titulo || 'Clase en Directo · GEN Yoga';
        lbState.hostName = sessionData.host_name || 'Estudio GEN Yoga';
        lbState.provider = sessionData.provider || 'webrtc_broadcast';
        lbState.maxViewers = Number(sessionData.max_viewers || 6);
        lbState.channelName = sessionData.room_channel;
        lbState.iceServers = Array.isArray(sessionData.ice_servers) && sessionData.ice_servers.length
            ? sessionData.ice_servers
            : DEFAULT_ICE_SERVERS;
        lbState.peerId = `lb-host-${Math.random().toString(36).slice(2, 10)}`;
        lbState.facingMode = 'user';
        lbState.micEnabled = true;
        lbState.camEnabled = true;
        lbState.active = true;

        openModalLayout('broadcaster');
        setElText('lb-room-title', lbState.titulo);
        setElText('lb-room-sub', lbState.provider === 'cloudflare_sfu'
            ? 'Emisión en directo · Cloudflare Realtime SFU (alta capacidad)'
            : `Emisión en directo · WebRTC privado (hasta ${lbState.maxViewers} alumnos)`);

        // Capturar cámara + micro del estudio
        try {
            lbState.localStream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    frameRate: { ideal: 24, max: 30 },
                    facingMode: lbState.facingMode
                },
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });
        } catch (camErr) {
            try {
                lbState.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
                lbState.camEnabled = false;
            } catch (audErr) {
                await cerrarClaseDirecto();
                if (typeof Swal !== 'undefined') {
                    Swal.fire({
                        icon: 'warning',
                        title: 'Permisos de cámara/micrófono necesarios',
                        text: 'Para emitir la clase en directo desde el estudio necesitas permitir acceso a cámara o micrófono en este dispositivo.',
                        confirmButtonColor: '#795244'
                    });
                }
                return;
            }
        }

        const previewVid = document.getElementById('lb-broadcaster-video');
        if (previewVid) {
            previewVid.srcObject = lbState.localStream;
            previewVid.muted = true;
            try { await previewVid.play(); } catch (_) { }
        }

        updateBroadcasterControlsUi();
        updateViewerCountUi();

        // Conectar canal privado Supabase Realtime
        const supa = getSupa();
        await supa.realtime.setAuth();
        const ch = supa.channel(lbState.channelName, {
            config: { broadcast: { self: false }, private: true }
        });
        lbState.channel = ch;

        ch.on('broadcast', { event: 'viewer_hello' }, async ({ payload }) => {
            if (!lbState.active || lbState.mode !== 'broadcaster') return;
            const viewerPeerId = payload?.from;
            if (!viewerPeerId) return;
            if (lbState.provider === 'cloudflare_sfu') {
                sendSignal('sfu_ready', { to: viewerPeerId, hostName: lbState.hostName });
                // Seguimiento ligero de contador en SFU
                if (!lbState.viewerPeers.has(viewerPeerId)) {
                    lbState.viewerPeers.set(viewerPeerId, { pc: { close() { } }, userId: payload.userId || '', userName: payload.userName || 'Alumno' });
                    updateViewerCountUi();
                }
                return;
            }
            await connectNewViewerP2P(viewerPeerId, payload.userId, payload.userName);
        });

        ch.on('broadcast', { event: 'answer_from_viewer' }, async ({ payload }) => {
            if (!lbState.active || lbState.mode !== 'broadcaster') return;
            if (payload?.to && payload.to !== lbState.peerId) return;
            const entry = lbState.viewerPeers.get(payload?.from);
            if (!entry || !payload?.sdp) return;
            try {
                await entry.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: payload.sdp }));
                while (entry.iceQueue.length > 0) {
                    const c = entry.iceQueue.shift();
                    try { await entry.pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) { }
                }
            } catch (err) {
                console.warn('Error aplicando answer del alumno:', err);
            }
        });

        ch.on('broadcast', { event: 'ice_from_viewer' }, async ({ payload }) => {
            if (!lbState.active || lbState.mode !== 'broadcaster') return;
            if (payload?.to && payload.to !== lbState.peerId) return;
            const entry = lbState.viewerPeers.get(payload?.from);
            if (!entry || !payload?.candidate) return;
            if (entry.pc.remoteDescription && entry.pc.remoteDescription.type) {
                try { await entry.pc.addIceCandidate(new RTCIceCandidate(payload.candidate)); } catch (_) { }
            } else {
                entry.iceQueue.push(payload.candidate);
            }
        });

        ch.on('broadcast', { event: 'viewer_bye' }, ({ payload }) => {
            if (payload?.from) closeViewerPeer(payload.from);
        });

        ch.on('broadcast', { event: 'viewer_reaction' }, ({ payload }) => {
            if (!payload) return;
            const found = QUICK_REACTIONS.find((r) => r.id === payload.reactionId);
            if (!found) return;
            pushReactionToast(String(payload.userName || 'Alumno').slice(0, 40), found.icon, found.label);
        });

        await new Promise((resolve, reject) => {
            let done = false;
            const timeout = setTimeout(() => {
                if (!done) { done = true; resolve(); }
            }, 8000);
            ch.subscribe((status) => {
                if (status === 'SUBSCRIBED' && !done) {
                    done = true;
                    clearTimeout(timeout);
                    resolve();
                } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !done) {
                    done = true;
                    clearTimeout(timeout);
                    reject(new Error('No se pudo conectar al canal privado de emisión.'));
                }
            });
        });

        if (lbState.provider === 'cloudflare_sfu') {
            await publishToCloudflareSfu();
        } else {
            sendSignal('broadcaster_ready', { hostName: lbState.hostName });
        }

        lbState.startedAtMs = Date.now();
        toggleEl('lb-room-timer', true);
        updateTimerUi();
        lbState.timerInterval = setInterval(updateTimerUi, 1000);
    }

    // =========================================================================
    // MOTOR RECEPTOR (Alumno — SOLO RECEPCIÓN, SIN CÁMARA/MICRO, SESIÓN ÚNICA)
    // =========================================================================

    function setViewerWaiting(show, title, sub) {
        toggleEl('lb-viewer-waiting', show);
        if (title) setElText('lb-viewer-waiting-title', title);
        if (sub) setElText('lb-viewer-waiting-sub', sub);
    }

    function attachRemoteStreamToViewer(stream) {
        const video = document.getElementById('lb-viewer-video');
        if (!video || !stream) return;
        if (video.srcObject !== stream) {
            video.srcObject = stream;
        }
        video.muted = lbState.viewerMuted;
        lbState.viewerConnected = true;
        setViewerWaiting(false);
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
                // Autoplay con audio bloqueado por navegador: arrancar silenciado y ofrecer botón 1-clic
                video.muted = true;
                lbState.viewerMuted = true;
                toggleEl('lb-btn-unmute-overlay', true);
                try { video.play(); } catch (_) { }
            });
        }
    }

    async function subscribeToCloudflareSfuViewer() {
        const supa = getSupa();
        if (!supa || !lbState.active || lbState.mode !== 'viewer') return;
        const { data, error } = await supa.functions.invoke('live-class-session', {
            body: { action: 'cf_sfu_subscribe', room_id: lbState.roomId }
        });
        if (error || !data?.ok || !data?.sessionDescription) {
            setViewerWaiting(true, 'Esperando al inicio del estudio...', 'En cuanto el profesor inicie la emisión verás la clase aquí automáticamente.');
            return;
        }
        if (lbState.viewerPc) {
            try { lbState.viewerPc.close(); } catch (_) { }
        }
        const pc = new RTCPeerConnection({ iceServers: lbState.iceServers });
        lbState.viewerPc = pc;
        const remoteStream = new MediaStream();
        pc.ontrack = (ev) => {
            if (ev.streams && ev.streams[0]) {
                attachRemoteStreamToViewer(ev.streams[0]);
            } else if (ev.track) {
                remoteStream.addTrack(ev.track);
                attachRemoteStreamToViewer(remoteStream);
            }
        };
        await pc.setRemoteDescription(new RTCSessionDescription(data.sessionDescription));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await supa.functions.invoke('live-class-session', {
            body: {
                action: 'cf_sfu_renegotiate',
                room_id: lbState.roomId,
                viewer_cf_session_id: data.viewer_cf_session_id,
                sdp: pc.localDescription.sdp
            }
        });
    }

    async function handleOfferFromBroadcaster(payload) {
        if (!lbState.active || lbState.mode !== 'viewer') return;
        if (payload?.to && payload.to !== lbState.peerId) return;
        if (!payload?.sdp || !payload?.from) return;

        if (lbState.viewerPc) {
            try { lbState.viewerPc.close(); } catch (_) { }
        }
        lbState.viewerIceQueue = [];
        lbState.viewerBroadcasterPeerId = payload.from;

        const pc = new RTCPeerConnection({ iceServers: lbState.iceServers });
        lbState.viewerPc = pc;
        const remoteStream = new MediaStream();

        pc.ontrack = (ev) => {
            if (ev.streams && ev.streams[0]) {
                attachRemoteStreamToViewer(ev.streams[0]);
            } else if (ev.track) {
                remoteStream.addTrack(ev.track);
                attachRemoteStreamToViewer(remoteStream);
            }
        };

        pc.onicecandidate = (ev) => {
            if (ev.candidate) {
                sendSignal('ice_from_viewer', {
                    to: lbState.viewerBroadcasterPeerId,
                    candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate
                });
            }
        };

        pc.onconnectionstatechange = () => {
            const st = pc.connectionState;
            if (st === 'connected') {
                lbState.viewerConnected = true;
                setViewerWaiting(false);
            } else if (st === 'disconnected' || st === 'failed') {
                lbState.viewerConnected = false;
                setViewerWaiting(true, 'Reconectando con el estudio...', 'Restableciendo la señal de la clase en directo...');
                sendSignal('viewer_hello', {
                    userId: lbState.userId,
                    userName: lbState.userName,
                    viewerSessionId: lbState.viewerSessionId
                });
            }
        };

        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: payload.sdp }));
        while (lbState.viewerIceQueue.length > 0) {
            const c = lbState.viewerIceQueue.shift();
            try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) { }
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal('answer_from_viewer', {
            to: lbState.viewerBroadcasterPeerId,
            sdp: answer.sdp
        });
    }

    async function startViewerFlow(sessionData) {
        lbState.mode = 'viewer';
        lbState.roomId = sessionData.room_id;
        lbState.titulo = sessionData.titulo || 'Clase en Directo · GEN Yoga';
        lbState.hostName = sessionData.host_name || 'Estudio GEN Yoga';
        lbState.provider = sessionData.provider || 'webrtc_broadcast';
        lbState.channelName = sessionData.room_channel;
        lbState.iceServers = Array.isArray(sessionData.ice_servers) && sessionData.ice_servers.length
            ? sessionData.ice_servers
            : DEFAULT_ICE_SERVERS;
        lbState.peerId = `lb-view-${Math.random().toString(36).slice(2, 10)}`;
        lbState.userId = sessionData.user_id || '';
        lbState.userName = sessionData.user_name || 'Alumno';
        lbState.viewerSessionId = sessionData.viewer_session_id || '';
        lbState.watermarkText = sessionData.watermark_text || lbState.userName;
        lbState.viewerConnected = false;
        lbState.viewerMuted = false;
        lbState.active = true;

        openModalLayout('viewer');
        setElText('lb-room-title', lbState.titulo);
        setElText('lb-room-sub', `Imparte ${lbState.hostName} · Solo recepción (tu cámara y micro están apagados)`);
        setElText('lb-viewer-watermark', `${lbState.watermarkText} · GEN Yoga Live`);
        setViewerWaiting(true, 'Conectando con el estudio...', 'Tu cámara y micrófono permanecen completamente desactivados. La emisión aparecerá en segundos.');

        const supa = getSupa();
        await supa.realtime.setAuth();
        const ch = supa.channel(lbState.channelName, {
            config: { broadcast: { self: false }, private: true }
        });
        lbState.channel = ch;

        ch.on('broadcast', { event: 'broadcaster_ready' }, () => {
            if (!lbState.active || lbState.mode !== 'viewer') return;
            sendSignal('viewer_hello', {
                userId: lbState.userId,
                userName: lbState.userName,
                viewerSessionId: lbState.viewerSessionId
            });
        });

        ch.on('broadcast', { event: 'sfu_ready' }, () => {
            if (!lbState.active || lbState.mode !== 'viewer') return;
            void subscribeToCloudflareSfuViewer();
        });

        ch.on('broadcast', { event: 'offer_to_viewer' }, async ({ payload }) => {
            try {
                await handleOfferFromBroadcaster(payload);
            } catch (err) {
                console.warn('Error manejando oferta del emisor:', err);
            }
        });

        ch.on('broadcast', { event: 'ice_from_broadcaster' }, async ({ payload }) => {
            if (!lbState.active || lbState.mode !== 'viewer') return;
            if (payload?.to && payload.to !== lbState.peerId) return;
            if (!payload?.candidate) return;
            if (lbState.viewerPc && lbState.viewerPc.remoteDescription && lbState.viewerPc.remoteDescription.type) {
                try { await lbState.viewerPc.addIceCandidate(new RTCIceCandidate(payload.candidate)); } catch (_) { }
            } else {
                lbState.viewerIceQueue.push(payload.candidate);
            }
        });

        ch.on('broadcast', { event: 'room_full' }, ({ payload }) => {
            if (payload?.to && payload.to !== lbState.peerId) return;
            setViewerWaiting(true, 'Aforo de directo completo', `Se alcanzó el límite actual de ${payload?.maxViewers || 6} alumnos conectados.`);
        });

        // Antipiratería: si la misma cuenta abre el directo en otro dispositivo, expulsar la pestaña antigua
        ch.on('broadcast', { event: 'viewer_superseded' }, ({ payload }) => {
            if (!payload || !lbState.userId) return;
            if (payload.userId === lbState.userId && payload.viewerSessionId && payload.viewerSessionId !== lbState.viewerSessionId) {
                void cerrarClaseDirecto();
                if (typeof Swal !== 'undefined') {
                    Swal.fire({
                        icon: 'info',
                        title: 'Sesión abierta en otro dispositivo',
                        text: 'Esta clase en directo se ha abierto con tu cuenta en otro dispositivo. Solo se permite una reproducción simultánea por alumno.',
                        confirmButtonColor: '#795244'
                    });
                }
            }
        });

        ch.on('broadcast', { event: 'broadcast_ended' }, ({ payload }) => {
            if (!lbState.active || lbState.mode !== 'viewer') return;
            if (lbState.viewerBroadcasterPeerId && payload?.from && payload.from !== lbState.viewerBroadcasterPeerId) return;
            void cerrarClaseDirecto();
            if (typeof Swal !== 'undefined') {
                Swal.fire({
                    icon: 'info',
                    title: 'Clase en directo finalizada',
                    text: 'El estudio ha concluido la emisión. ¡Gracias por practicar con GEN Yoga!',
                    confirmButtonColor: '#795244'
                });
            }
        });

        await new Promise((resolve, reject) => {
            let done = false;
            const timeout = setTimeout(() => {
                if (!done) { done = true; resolve(); }
            }, 8000);
            ch.subscribe((status) => {
                if (status === 'SUBSCRIBED' && !done) {
                    done = true;
                    clearTimeout(timeout);
                    resolve();
                } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !done) {
                    done = true;
                    clearTimeout(timeout);
                    reject(new Error('No se pudo conectar al canal privado de la clase.'));
                }
            });
        });

        // Notificar sesión única para desplazar pestañas antiguas del mismo alumno
        sendSignal('viewer_superseded', {
            userId: lbState.userId,
            viewerSessionId: lbState.viewerSessionId
        });

        if (lbState.provider === 'cloudflare_sfu') {
            await subscribeToCloudflareSfuViewer();
        } else {
            const announce = () => {
                if (!lbState.active || lbState.mode !== 'viewer' || lbState.viewerConnected) return;
                sendSignal('viewer_hello', {
                    userId: lbState.userId,
                    userName: lbState.userName,
                    viewerSessionId: lbState.viewerSessionId
                });
            };
            announce();
            lbState.viewerHelloTimer = setInterval(announce, 3500);
        }

        lbState.startedAtMs = Date.now();
        toggleEl('lb-room-timer', true);
        updateTimerUi();
        lbState.timerInterval = setInterval(updateTimerUi, 1000);
    }

    // =========================================================================
    // CONTROLES DE MODAL Y ACCIONES DE USUARIO
    // =========================================================================

    function openModalLayout(mode) {
        const modal = document.getElementById('modal-clase-directo-room');
        if (!modal) return;
        modal.classList.remove('hidden');
        document.body.classList.add('overflow-hidden');
        toggleEl('lb-broadcaster-stage', mode === 'broadcaster');
        toggleEl('lb-viewer-stage', mode === 'viewer');
        toggleEl('lb-btn-end-broadcast', mode === 'broadcaster');
        toggleEl('lb-broadcaster-badge', mode === 'broadcaster');
        toggleEl('lb-btn-unmute-overlay', false);
        const feed = document.getElementById('lb-reactions-feed');
        if (feed) feed.innerHTML = '';
    }

    async function cerrarClaseDirecto() {
        if (lbState.mode === 'viewer') {
            sendSignal('viewer_bye', {});
        }
        lbState.active = false;
        if (lbState.timerInterval) {
            clearInterval(lbState.timerInterval);
            lbState.timerInterval = null;
        }
        if (lbState.viewerHelloTimer) {
            clearInterval(lbState.viewerHelloTimer);
            lbState.viewerHelloTimer = null;
        }
        if (lbState.isRecordingLocal && lbState.mediaRecorder) {
            try { lbState.mediaRecorder.stop(); } catch (_) { }
        }
        for (const pid of Array.from(lbState.viewerPeers.keys())) {
            closeViewerPeer(pid);
        }
        if (lbState.cfBroadcasterPc) {
            try { lbState.cfBroadcasterPc.close(); } catch (_) { }
            lbState.cfBroadcasterPc = null;
        }
        if (lbState.viewerPc) {
            try { lbState.viewerPc.close(); } catch (_) { }
            lbState.viewerPc = null;
        }
        if (lbState.localStream) {
            lbState.localStream.getTracks().forEach((t) => { try { t.stop(); } catch (_) { } });
            lbState.localStream = null;
        }
        if (lbState.channel) {
            const supa = getSupa();
            try { if (supa) supa.removeChannel(lbState.channel); } catch (_) { }
            lbState.channel = null;
        }
        const bv = document.getElementById('lb-broadcaster-video');
        if (bv) bv.srcObject = null;
        const vv = document.getElementById('lb-viewer-video');
        if (vv) vv.srcObject = null;
        const modal = document.getElementById('modal-clase-directo-room');
        if (modal) modal.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
        lbState.mode = null;
        lbState.viewerConnected = false;
    }

    async function finalizarClaseDirecto() {
        const roomId = lbState.roomId;
        sendSignal('broadcast_ended', {});
        const supa = getSupa();
        if (supa && roomId) {
            try {
                await supa.functions.invoke('live-class-session', {
                    body: { action: 'end_broadcast', room_id: roomId }
                });
            } catch (e) {
                console.warn('Error finalizando directo:', e);
            }
        }
        await cerrarClaseDirecto();
        void cargarClasesDirectoUsuario();
    }

    function toggleBroadcasterMic() {
        if (!lbState.localStream) return;
        lbState.micEnabled = !lbState.micEnabled;
        lbState.localStream.getAudioTracks().forEach((t) => { t.enabled = lbState.micEnabled; });
        updateBroadcasterControlsUi();
    }

    function toggleBroadcasterCam() {
        if (!lbState.localStream) return;
        lbState.camEnabled = !lbState.camEnabled;
        lbState.localStream.getVideoTracks().forEach((t) => { t.enabled = lbState.camEnabled; });
        updateBroadcasterControlsUi();
    }

    async function flipBroadcasterCamera() {
        if (!lbState.localStream || lbState.mode !== 'broadcaster') return;
        const nextFacing = lbState.facingMode === 'user' ? 'environment' : 'user';
        try {
            const nextStream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 }, facingMode: nextFacing },
                audio: false
            });
            const newTrack = nextStream.getVideoTracks()[0];
            if (!newTrack) return;
            const oldTrack = lbState.localStream.getVideoTracks()[0];
            if (oldTrack) {
                lbState.localStream.removeTrack(oldTrack);
                try { oldTrack.stop(); } catch (_) { }
            }
            lbState.localStream.addTrack(newTrack);
            lbState.facingMode = nextFacing;
            newTrack.enabled = lbState.camEnabled;

            // Reemplazar pista en todos los peers conectados sin cortar la emisión
            for (const entry of lbState.viewerPeers.values()) {
                const sender = entry.pc?.getSenders?.().find((s) => s.track && s.track.kind === 'video');
                if (sender) {
                    try { await sender.replaceTrack(newTrack); } catch (_) { }
                }
            }
            if (lbState.cfBroadcasterPc) {
                const sender = lbState.cfBroadcasterPc.getSenders().find((s) => s.track && s.track.kind === 'video');
                if (sender) {
                    try { await sender.replaceTrack(newTrack); } catch (_) { }
                }
            }
            const pv = document.getElementById('lb-broadcaster-video');
            if (pv) {
                pv.classList.toggle('-scale-x-100', nextFacing === 'user');
            }
        } catch (err) {
            console.warn('No se pudo cambiar la cámara:', err);
        }
    }

    function toggleBroadcasterLocalRecording() {
        if (!lbState.localStream || typeof MediaRecorder === 'undefined') return;
        if (lbState.isRecordingLocal && lbState.mediaRecorder) {
            try { lbState.mediaRecorder.stop(); } catch (_) { }
            return;
        }
        try {
            lbState.recordedChunks = [];
            const mimeCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
            const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
            const rec = new MediaRecorder(lbState.localStream, mimeType ? { mimeType } : undefined);
            const isMp4 = /mp4/i.test(mimeType);
            const fileExt = isMp4 ? 'mp4' : 'webm';
            rec.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) lbState.recordedChunks.push(ev.data);
            };
            rec.onstop = () => {
                lbState.isRecordingLocal = false;
                updateBroadcasterControlsUi();
                if (lbState.recordedChunks.length > 0) {
                    const blob = new Blob(lbState.recordedChunks, { type: mimeType || (isMp4 ? 'video/mp4' : 'video/webm') });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
                    a.href = url;
                    a.download = `GEN-Yoga-Directo_${stamp}.${fileExt}`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 10000);
                }
            };
            rec.start(2000);
            lbState.mediaRecorder = rec;
            lbState.isRecordingLocal = true;
            updateBroadcasterControlsUi();
        } catch (e) {
            console.warn('Grabación local no soportada en este navegador:', e);
        }
    }

    function toggleViewerMute() {
        const video = document.getElementById('lb-viewer-video');
        if (!video) return;
        lbState.viewerMuted = !lbState.viewerMuted;
        video.muted = lbState.viewerMuted;
        toggleEl('lb-btn-unmute-overlay', false);
        const icon = document.getElementById('lb-icon-viewer-vol');
        if (icon) {
            icon.className = lbState.viewerMuted ? 'ph-bold ph-speaker-slash text-xl' : 'ph-bold ph-speaker-high text-xl';
        }
    }

    function unmuteViewerFromOverlay() {
        const video = document.getElementById('lb-viewer-video');
        if (!video) return;
        lbState.viewerMuted = false;
        video.muted = false;
        try { video.play(); } catch (_) { }
        toggleEl('lb-btn-unmute-overlay', false);
        const icon = document.getElementById('lb-icon-viewer-vol');
        if (icon) icon.className = 'ph-bold ph-speaker-high text-xl';
    }

    function toggleViewerFullscreen() {
        const stage = document.getElementById('lb-viewer-stage');
        const video = document.getElementById('lb-viewer-video');
        if (!stage) return;
        if (document.fullscreenElement) {
            document.exitFullscreen?.().catch?.(() => { });
        } else if (typeof stage.requestFullscreen === 'function') {
            stage.requestFullscreen().catch(() => {
                try { video?.webkitEnterFullscreen?.(); } catch (_) { }
            });
        } else if (video && typeof video.webkitEnterFullscreen === 'function') {
            try { video.webkitEnterFullscreen(); } catch (_) { }
        }
    }

    function enviarReaccionDirecto(reactionId) {
        if (!lbState.active || lbState.mode !== 'viewer') return;
        const found = QUICK_REACTIONS.find((r) => r.id === reactionId);
        if (!found) return;
        sendSignal('viewer_reaction', {
            reactionId: found.id,
            userName: lbState.userName || 'Alumno'
        });
        pushReactionToast('Tú', found.icon, found.label);
    }

    // =========================================================================
    // PUNTO DE ENTRADA PRINCIPAL: ABRIR EMISOR O RECEPTOR
    // =========================================================================

    async function abrirClaseDirecto(roomId, roleMode) {
        const supa = getSupa();
        if (!supa || !roomId || lbState.joining) return;
        lbState.joining = true;
        try {
            if (lbState.active) await cerrarClaseDirecto();
            const action = roleMode === 'broadcaster' ? 'join_broadcaster' : 'join_viewer';
            const { data, error } = await supa.functions.invoke('live-class-session', {
                body: { action, room_id: String(roomId) }
            });
            if (error || !data?.ok) {
                const msg = data?.error || error?.message || 'No se pudo conectar a la clase en directo.';
                if (typeof Swal !== 'undefined') {
                    Swal.fire({ icon: 'info', title: 'Clases Online en Directo', text: msg, confirmButtonColor: '#795244' });
                }
                return;
            }
            if (action === 'join_broadcaster') {
                await startBroadcasterFlow(data);
            } else {
                await startViewerFlow(data);
            }
        } catch (err) {
            try { await cerrarClaseDirecto(); } catch (_) { }
            if (typeof Swal !== 'undefined') {
                Swal.fire({ icon: 'error', title: 'Error de conexión', text: err?.message || 'Error inesperado.', confirmButtonColor: '#795244' });
            }
        } finally {
            lbState.joining = false;
        }
    }

    window.addEventListener('pagehide', () => {
        if (lbState.active) void cerrarClaseDirecto();
    });

    async function crearNuevaSalaDirectoUI() {
        const supa = getSupa();
        if (!supa || typeof Swal === 'undefined') return;
        const { value: formValues } = await Swal.fire({
            title: 'Nueva Clase en Directo',
            html: `
                <div class="text-left space-y-3 text-sm">
                    <div>
                        <label class="block text-xs font-bold text-cocoa mb-1">Título de la emisión</label>
                        <input id="swal-lb-titulo" type="text" class="w-full px-3 py-2 rounded-xl border border-cocoa/20 text-sm" placeholder="Ej. Vinyasa Flow en Directo · Mañana" value="Clase de Yoga en Directo">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-cocoa mb-1">Duración estimada (minutos)</label>
                        <input id="swal-lb-dur" type="number" min="15" max="240" value="75" class="w-full px-3 py-2 rounded-xl border border-cocoa/20 text-sm">
                    </div>
                    <label class="flex items-center gap-2 text-xs text-cocoa/80 pt-1 cursor-pointer">
                        <input id="swal-lb-pilot" type="checkbox" checked class="w-4 h-4 accent-emerald-700">
                        <span>Modo piloto privado (solo visible para cuentas de prueba, profesores y admin)</span>
                    </label>
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: 'Crear emisión',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#059669',
            preConfirm: () => ({
                titulo: document.getElementById('swal-lb-titulo')?.value?.trim() || 'Clase de Yoga en Directo',
                duracion_minutos: Number(document.getElementById('swal-lb-dur')?.value || 75),
                is_pilot: Boolean(document.getElementById('swal-lb-pilot')?.checked)
            })
        });
        if (!formValues) return;
        const { data, error } = await supa.functions.invoke('live-class-session', {
            body: Object.assign({ action: 'create_room' }, formValues)
        });
        if (error || !data?.ok) {
            Swal.fire('Error', data?.error || error?.message || 'No se pudo crear la sala.', 'error');
            return;
        }
        await cargarClasesDirectoUsuario();
        const launch = await Swal.fire({
            icon: 'success',
            title: 'Emisión preparada',
            text: `Sala "${data.titulo}" lista (${data.provider === 'cloudflare_sfu' ? 'Cloudflare SFU' : 'WebRTC Directo'}). ¿Quieres iniciar cámara ahora?`,
            showCancelButton: true,
            confirmButtonText: 'Emitir ahora',
            cancelButtonText: 'Más tarde',
            confirmButtonColor: '#059669'
        });
        if (launch.isConfirmed) {
            await abrirClaseDirecto(data.room_id, 'broadcaster');
        }
    }

    async function guardarConfigClasesDirectoAdmin() {
        const supa = getSupa();
        if (!supa) return;
        const enabled = Boolean(document.getElementById('lb-cfg-enabled')?.checked);
        const provider = document.getElementById('lb-cfg-provider')?.value || 'webrtc_broadcast';
        const accessMode = document.getElementById('lb-cfg-access-mode')?.value || 'flexible';
        const { error } = await supa
            .from('live_class_config')
            .update({
                enabled,
                provider,
                access_mode: accessMode,
                updated_at: new Date().toISOString()
            })
            .eq('id', 1);
        if (error) {
            if (typeof Swal !== 'undefined') Swal.fire('Error', error.message, 'error');
            return;
        }
        if (typeof Swal !== 'undefined') {
            Swal.fire({
                icon: 'success',
                title: 'Ajustes de Directos guardados',
                text: enabled
                    ? 'Clases en Directo activadas para los alumnos según el modelo de acceso elegido.'
                    : 'Módulo oculto en producción (solo visible para equipo y cuentas piloto).',
                confirmButtonColor: '#795244'
            });
        }
        await cargarClasesDirectoUsuario();
    }

    // =========================================================================
    // RENDERIZADO DE TARJETAS EN ALUMNO, PROFESOR Y ADMIN
    // =========================================================================

    function renderRoomCardHtml(room, opts) {
        const isLive = room.status === 'live';
        const badge = isLive
            ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-black uppercase"><span class="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse"></span> EN DIRECTO</span>'
            : '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">Lista para emitir</span>';
        const pilotTag = room.is_pilot
            ? '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">Piloto</span>'
            : '';
        const providerTag = room.provider === 'cloudflare_sfu'
            ? 'Cloudflare SFU'
            : `WebRTC Directo · máx. ${room.max_viewers || 6}`;

        const buttons = [];
        if (opts.canBroadcast && room.is_broadcaster) {
            buttons.push(`
                <button type="button" onclick="abrirClaseDirecto('${esc(room.room_id)}', 'broadcaster')"
                    class="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0">
                    <i class="ph-bold ph-broadcast text-sm"></i> Emitir como Estudio
                </button>
            `);
        }
        if (opts.canWatch) {
            const disabledAttr = room.has_access ? '' : 'disabled';
            const watchLabel = room.has_access ? (isLive ? 'Ver directo ahora' : 'Entrar a la sala') : 'Requiere entrada';
            buttons.push(`
                <button type="button" onclick="abrirClaseDirecto('${esc(room.room_id)}', 'viewer')" ${disabledAttr}
                    class="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0">
                    <i class="ph-bold ph-television-simple text-sm"></i> ${esc(watchLabel)}
                </button>
            `);
        }

        return `
            <div class="rounded-2xl bg-white border border-emerald-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                <div class="space-y-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-bold text-sm text-cocoa truncate">${esc(room.titulo)}</span>
                        ${badge}
                        ${pilotTag}
                    </div>
                    <div class="text-xs text-cocoa/75 flex items-center gap-2 flex-wrap">
                        <span><i class="ph-bold ph-user-circle text-emerald-700"></i> ${esc(room.host_name || 'Estudio GEN Yoga')}</span>
                        <span>·</span>
                        <span class="text-[11px] font-semibold text-emerald-800">${esc(providerTag)}</span>
                    </div>
                    ${room.descripcion ? `<p class="text-[11px] text-cocoa/60">${esc(room.descripcion)}</p>` : ''}
                </div>
                <div class="flex items-center gap-2 flex-wrap shrink-0">
                    ${buttons.join('')}
                </div>
            </div>
        `;
    }

    async function cargarClasesDirectoUsuario() {
        const supa = getSupa();
        const alumBox = document.getElementById('alumno-clases-directo-container');
        const profBox = document.getElementById('profesor-clases-directo-container');
        const adminBox = document.getElementById('admin-clases-directo-container');
        if (!supa || (!alumBox && !profBox && !adminBox)) return;

        try {
            const { data, error } = await supa.rpc('obtener_clases_directo_disponibles');
            if (error || !data || !data.visible) {
                if (alumBox) { alumBox.classList.add('hidden'); alumBox.innerHTML = ''; }
                if (profBox) { profBox.classList.add('hidden'); profBox.innerHTML = ''; }
                if (adminBox) { adminBox.classList.add('hidden'); adminBox.innerHTML = ''; }
                return;
            }

            const rooms = Array.isArray(data.rooms) ? data.rooms : [];
            const isAdminUser = Boolean(data.is_admin);
            const isStaffUser = Boolean(data.is_staff);
            const saldoDirecto = Number(data.saldo_clases_directo || 0);

            // 1. Panel Admin (dentro de la sección privada de videollamadas/piloto)
            if (adminBox) {
                if (isAdminUser) {
                    adminBox.innerHTML = `
                        <div class="bg-gradient-to-br from-white/95 to-emerald-50/50 rounded-3xl p-5 sm:p-6 border border-emerald-200/80 shadow-sm space-y-5 mt-6">
                            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-cocoa/10">
                                <div>
                                    <div class="flex items-center gap-2 flex-wrap mb-1">
                                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${data.enabled ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-amber-100 text-amber-900 border border-amber-300'}">
                                            <i class="ph-bold ${data.enabled ? 'ph-broadcast' : 'ph-lock-key'}"></i>
                                            ${data.enabled ? 'Activo en producción' : 'Oculto en producción · Solo piloto'}
                                        </span>
                                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">1 Emisor → N Receptores</span>
                                    </div>
                                    <h3 class="brand-font text-lg font-bold text-cocoa flex items-center gap-2">
                                        <i class="ph-bold ph-broadcast text-emerald-700"></i> Clases Online en Directo (Estudio → Alumnos)
                                    </h3>
                                    <p class="text-xs text-cocoa/65 mt-0.5">El centro emite desde un único dispositivo y los alumnos autorizados ven la clase sin cámara/micro, con sesión única antipiratería y soporte Cloudflare SFU.</p>
                                </div>
                                <div class="flex flex-wrap items-center gap-2 self-start sm:self-center">
                                    <button type="button" onclick="crearNuevaSalaDirectoUI()"
                                        class="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider shadow-2xs transition flex items-center gap-1.5 cursor-pointer">
                                        <i class="ph-bold ph-plus-circle text-sm"></i> Nueva emisión
                                    </button>
                                    <button type="button" onclick="guardarConfigClasesDirectoAdmin()"
                                        class="px-3.5 py-2 rounded-xl bg-cocoa hover:brightness-110 text-white text-xs font-bold uppercase tracking-wider shadow-2xs transition flex items-center gap-1.5 cursor-pointer">
                                        <i class="ph-bold ph-floppy-disk text-sm"></i> Guardar ajustes
                                    </button>
                                </div>
                            </div>

                            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div class="bg-white rounded-2xl p-4 border border-cocoa/10 space-y-2">
                                    <label class="flex items-center justify-between gap-2 cursor-pointer">
                                        <span class="text-xs font-black uppercase tracking-wider text-cocoa">Visible en producción</span>
                                        <input type="checkbox" id="lb-cfg-enabled" ${data.enabled ? 'checked' : ''} class="w-4 h-4 accent-emerald-700 cursor-pointer">
                                    </label>
                                    <p class="text-[11px] text-cocoa/55">Mantener desactivado mientras perfilas tarifas y pruebas. Oculto para clientes normales.</p>
                                </div>
                                <div class="bg-white rounded-2xl p-4 border border-cocoa/10 space-y-2">
                                    <label for="lb-cfg-provider" class="text-xs font-black uppercase tracking-wider text-cocoa block">Motor de emisión</label>
                                    <select id="lb-cfg-provider" class="w-full px-3 py-2 rounded-xl border border-cocoa/15 bg-white text-xs font-bold text-cocoa cursor-pointer">
                                        <option value="webrtc_broadcast" ${data.provider === 'webrtc_broadcast' ? 'selected' : ''}>WebRTC Directo GEN Yoga (0 € · hasta ${data.max_p2p_viewers || 6} alumnos)</option>
                                        <option value="cloudflare_sfu" ${data.provider === 'cloudflare_sfu' ? 'selected' : ''}>Cloudflare Realtime SFU (1.000 GB/mes gratis · hasta ${data.max_sfu_viewers || 100})</option>
                                    </select>
                                    <p class="text-[10px] text-cocoa/50">Al activar Cloudflare SFU añade <code>CLOUDFLARE_REALTIME_APP_ID</code> y <code>CLOUDFLARE_REALTIME_APP_TOKEN</code> en Supabase.</p>
                                </div>
                                <div class="bg-white rounded-2xl p-4 border border-cocoa/10 space-y-2">
                                    <label for="lb-cfg-access-mode" class="text-xs font-black uppercase tracking-wider text-cocoa block">Modelo de acceso (perfilable)</label>
                                    <select id="lb-cfg-access-mode" class="w-full px-3 py-2 rounded-xl border border-cocoa/15 bg-white text-xs font-bold text-cocoa cursor-pointer">
                                        <option value="flexible" ${data.access_mode === 'flexible' ? 'selected' : ''}>Flexible (entradas, mensual o reserva)</option>
                                        <option value="pass_only" ${data.access_mode === 'pass_only' ? 'selected' : ''}>Solo entradas/bonos de directo</option>
                                        <option value="subscription_only" ${data.access_mode === 'subscription_only' ? 'selected' : ''}>Solo pase mensual de directos</option>
                                        <option value="unlimited_included" ${data.access_mode === 'unlimited_included' ? 'selected' : ''}>Incluido en Bono Ilimitado</option>
                                        <option value="open_registered" ${data.access_mode === 'open_registered' ? 'selected' : ''}>Abierto a alumnos registrados</option>
                                    </select>
                                    <p class="text-[10px] text-cocoa/50">Puedes dar/quitar entradas desde Gestión de Bonos de cualquier usuario.</p>
                                </div>
                            </div>

                            <div class="space-y-2.5">
                                <div class="text-xs font-black uppercase tracking-wider text-cocoa/70">Salas de emisión activas / piloto (${rooms.length})</div>
                                ${rooms.length
                                    ? rooms.map((r) => renderRoomCardHtml(r, { canBroadcast: true, canWatch: true })).join('')
                                    : '<p class="text-xs text-cocoa/55 bg-white/70 border border-cocoa/10 rounded-2xl p-4">No hay emisiones programadas ahora mismo. Pulsa «Nueva emisión» para abrir una en segundos.</p>'}
                            </div>
                        </div>
                    `;
                    adminBox.classList.remove('hidden');
                } else {
                    adminBox.classList.add('hidden');
                    adminBox.innerHTML = '';
                }
            }

            // 2. Panel Profesor (Emisor Estudio — únicamente visible si tiene una clase online asignada a su nombre)
            if (profBox) {
                const assignedProfRooms = rooms.filter((r) => r && r.clase_id != null && r.is_broadcaster);
                if (isStaffUser && !isAdminUser && assignedProfRooms.length > 0) {
                    profBox.innerHTML = `
                        <div class="rounded-3xl bg-gradient-to-br from-emerald-50/90 via-white to-amber-50/50 border border-emerald-200/80 shadow-md p-5 space-y-4">
                            <div class="flex items-start justify-between gap-3 flex-wrap">
                                <div>
                                    <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-900 border border-rose-300 text-[10px] font-black uppercase tracking-wider mb-1.5">
                                        <i class="ph-bold ph-broadcast"></i> Emisión Estudio · 1 Emisor → Varios Alumnos
                                    </div>
                                    <h3 class="brand-font text-xl font-bold text-cocoa flex items-center gap-2">
                                        <i class="ph-bold ph-broadcast text-emerald-700"></i> Clases Online en Directo
                                    </h3>
                                    <p class="text-xs text-cocoa/65 mt-0.5">Retransmite tu clase online asignada desde el estudio directamente dentro de GEN Yoga.</p>
                                </div>
                                <div class="flex items-center gap-2 shrink-0">
                                    <button type="button" onclick="cargarClasesDirectoUsuario()" aria-label="Actualizar emisiones en directo"
                                        class="p-2 rounded-xl bg-white/80 hover:bg-white border border-cocoa/10 text-cocoa/70 hover:text-cocoa transition cursor-pointer">
                                        <i class="ph-bold ph-arrows-clockwise text-sm"></i>
                                    </button>
                                </div>
                            </div>
                            <div class="space-y-3">
                                ${assignedProfRooms.map((r) => renderRoomCardHtml(r, { canBroadcast: true, canWatch: false })).join('')}
                            </div>
                        </div>
                    `;
                    profBox.classList.remove('hidden');
                } else {
                    profBox.classList.add('hidden');
                    profBox.innerHTML = '';
                }
            }

            // 3. Panel Alumno (Solo recepción — únicamente visible cuando hay una clase ACTIVA en directo)
            if (alumBox) {
                const activeLiveRooms = rooms.filter((r) => r && r.status === 'live');
                if (!isStaffUser && activeLiveRooms.length > 0) {
                    alumBox.innerHTML = `
                        <div class="rounded-3xl bg-gradient-to-br from-emerald-50/90 via-white to-sand/30 border border-emerald-200/80 shadow-md p-5 space-y-4">
                            <div class="flex items-start justify-between gap-3">
                                <div>
                                    <div class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-black uppercase tracking-wider mb-1.5">
                                        <span class="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span> Directo desde el Estudio
                                    </div>
                                    <h3 class="brand-font text-xl font-bold text-cocoa flex items-center gap-2">
                                        <i class="ph-bold ph-television-simple text-emerald-700"></i> Clases Online en Directo
                                    </h3>
                                    <p class="text-xs text-cocoa/65 mt-0.5">Sigue la clase en directo desde casa (solo recepción: tu cámara y micrófono permanecen apagados).${saldoDirecto > 0 ? ` · Entradas disponibles: <strong>${saldoDirecto}</strong>` : ''}</p>
                                </div>
                                <button type="button" onclick="cargarClasesDirectoUsuario()" aria-label="Actualizar clases en directo"
                                    class="p-2 rounded-xl bg-white/80 hover:bg-white border border-cocoa/10 text-cocoa/70 hover:text-cocoa transition cursor-pointer shrink-0">
                                    <i class="ph-bold ph-arrows-clockwise text-sm"></i>
                                </button>
                            </div>
                            <div class="space-y-3">
                                ${activeLiveRooms.map((r) => renderRoomCardHtml(r, { canBroadcast: false, canWatch: true })).join('')}
                            </div>
                        </div>
                    `;
                    alumBox.classList.remove('hidden');
                } else {
                    alumBox.classList.add('hidden');
                    alumBox.innerHTML = '';
                }
            }
        } catch (err) {
            console.warn('No se pudieron cargar las clases en directo:', err?.message || err);
        }
    }

    // Exponer API pública para botones y pruebas E2E
    window.cargarClasesDirectoUsuario = cargarClasesDirectoUsuario;
    window.abrirClaseDirecto = abrirClaseDirecto;
    window.cerrarClaseDirecto = cerrarClaseDirecto;
    window.finalizarClaseDirecto = finalizarClaseDirecto;
    window.crearNuevaSalaDirectoUI = crearNuevaSalaDirectoUI;
    window.guardarConfigClasesDirectoAdmin = guardarConfigClasesDirectoAdmin;
    window.toggleBroadcasterMic = toggleBroadcasterMic;
    window.toggleBroadcasterCam = toggleBroadcasterCam;
    window.flipBroadcasterCamera = flipBroadcasterCamera;
    window.toggleBroadcasterLocalRecording = toggleBroadcasterLocalRecording;
    window.toggleViewerMute = toggleViewerMute;
    window.unmuteViewerFromOverlay = unmuteViewerFromOverlay;
    window.toggleViewerFullscreen = toggleViewerFullscreen;
    window.enviarReaccionDirecto = enviarReaccionDirecto;
    window.__GEN_LIVE_BROADCAST_STATE = lbState;

    // Si el perfil ya terminó de cargar antes de este script, hidratar tarjetas ahora
    if (typeof currentUser !== 'undefined' && currentUser) {
        void cargarClasesDirectoUsuario();
    }
})();
