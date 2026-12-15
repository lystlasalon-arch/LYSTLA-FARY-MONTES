

        'use strict';


       
/* =========================================
   28. CONFIGURACIÓN LOCAL
========================================= */

const STORAGE_KEY = 'lystla-admin-demo-v1';


const initialData = {

    services: [],

    products: [],

    promotions: [],

    appointments: [],

    settings: {

        phone: '',

        open: '09:00',

        close: '19:00',

        reminders: '12:00, 20:00'

    }

};


        
/* =========================================
   29. CARGAR DATOS
========================================= */

function loadData() {

    const base = structuredClone(initialData);

    try {

        const saved = localStorage.getItem(
            STORAGE_KEY
        );

        if (saved) {

            const parsed = JSON.parse(saved);

            if (
                parsed &&
                typeof parsed === 'object'
            ) {

                /*
                   Los servicios, productos y promociones
                   se cargarán desde Supabase.

                   No recuperamos los catálogos antiguos
                   guardados en el navegador.
                */

                base.services = [];

                base.products = [];

                base.promotions = [];


                /*
                   Conservamos las citas locales.
                */

                if (
                    Array.isArray(parsed.appointments)
                ) {

                    base.appointments =
                        parsed.appointments;

                }


                /*
                   Conservamos la configuración local.
                */

                if (
                    parsed.settings &&
                    typeof parsed.settings === 'object'
                ) {

                    base.settings = {

                        ...base.settings,

                        ...parsed.settings

                    };

                }

            }

        }

    } catch (error) {

        console.warn(
            'No fue posible leer los datos locales.',
            error
        );

    }

    return base;

}


let data = loadData();



        /* =========================================
           30. GUARDAR DATOS
        ========================================= */

        function saveData() {

            try {

                localStorage.setItem(
                    STORAGE_KEY,
                    JSON.stringify(data)
                );

                renderAll();

                return true;

            } catch (error) {

                alert(
                    'No fue posible guardar los cambios en este navegador.'
                );

                return false;

            }

        }


        /* =========================================
           31. HERRAMIENTAS GENERALES
        ========================================= */

        function $(id) {

            return document.getElementById(id);

        }


        function escapeHTML(value) {

            return String(value ?? '').replace(                /[&<>"']/g,
                (character) => {

                    const entities = {
                        '&': '&amp;',
                        '<': '&lt;',
                        '>': '&gt;',
                        '"': '&quot;',
                        "'": '&#39;'
                    };

                    return entities[character];

                }
            );

        }


        function money(value) {

            return new Intl.NumberFormat('es-MX', {
                style: 'currency',
                currency: 'MXN'
            }).format(Number(value) || 0);

        }


        function todayISO() {

            const now = new Date();

            const year = now.getFullYear();

            const month = String(
                now.getMonth() + 1
            ).padStart(2, '0');

            const day = String(
                now.getDate()
            ).padStart(2, '0');

            return `${year}-${month}-${day}`;

        }


        function currentTime() {

            const now = new Date();

            return [
                String(now.getHours()).padStart(2, '0'),
                String(now.getMinutes()).padStart(2, '0')
            ].join(':');

        }


        function generateId() {

            if (
                window.crypto &&
                typeof crypto.randomUUID === 'function'
            ) {

                return crypto.randomUUID();

            }

            return (
                Date.now().toString(36) +
                '-' +
                Math.random().toString(36).slice(2)
            );

        }


        function showToast(message) {

            const toast = $('toast');

            toast.textContent = message;

            toast.hidden = false;

            clearTimeout(showToast.timer);

            showToast.timer = setTimeout(() => {

                toast.hidden = true;

            }, 2600);

        }


        /* =========================================
           32. NAVEGACIÓN DE MÓDULOS
        ========================================= */

        function showTab(tabName) {

            document.querySelectorAll(
                '.view'
            ).forEach((view) => {

                view.hidden =
                    view.id !== `view-${tabName}`;

            });


            document.querySelectorAll(
                '.tab'
            ).forEach((button) => {

                button.classList.toggle(
                    'active',
                    button.dataset.tab === tabName
                );

            });

        }


        /* =========================================
           33. VALIDAR CONFLICTOS DE CITAS
        ========================================= */

        function minutesFromTime(time) {

            const parts = time.split(':').map(Number);

            return (
                parts[0] * 60 +
                parts[1]
            );

        }


        function hasConflict(candidate, excludeId = null) {

            const service = data.services.find(
                (item) => item.id === candidate.serviceId
            );

            if (!service) {
                return true;
            }


            const start = minutesFromTime(
                candidate.time
            );

            const end = start + Number(
                service.duration
            );


            const opening = minutesFromTime(
                data.settings.open
            );

            const closing = minutesFromTime(
                data.settings.close
            );


            if (
                start < opening ||
                end > closing
            ) {

                return true;

            }


            return data.appointments.some((appointment) => {

                if (
                    appointment.id === excludeId ||
                    appointment.date !== candidate.date ||
                    appointment.status === 'cancelada'
                ) {

                    return false;

                }


                const otherService = data.services.find(
                    (item) => {

                        return item.id === appointment.serviceId;

                    }
                );


                const otherStart = minutesFromTime(
                    appointment.time
                );

                const otherEnd =
                    otherStart +
                    Number(otherService?.duration || 60);


                return (
                    start < otherEnd &&
                    end > otherStart
                );

            });

        }


        /* =========================================
           34. MOSTRAR INDICADORES
        ========================================= */

        function renderMetrics() {
            const today = lyistlaLocalToday();
            const nowTime = currentTime();
            const reservations = Array.isArray(lyistlaAppointments)
                ? lyistlaAppointments.filter(lyistlaActiveStatus)
                : [];
            const todayCount = reservations.filter((appointment) =>
                appointment.appointment_date === today
            ).length;
            const upcomingCount = reservations.filter((appointment) =>
                appointment.appointment_date > today ||
                (appointment.appointment_date === today &&
                 String(appointment.appointment_time).slice(0, 5) >= nowTime)
            ).length;
            const servicesCount = data.services.filter((service) => service.active !== false).length;
            const alertsCount = data.products.filter((product) =>
                product.active !== false && Number(product.stock) <= 3
            ).length;
            $('metric-today').textContent = todayCount;
            $('metric-upcoming').textContent = upcomingCount;
            $('metric-services').textContent = servicesCount;
            $('metric-alerts').textContent = alertsCount;
        }


        /* =========================================
           35. MOSTRAR AGENDA
        ========================================= */

        function renderAppointmentList(targetId, date) {
            const target = $(targetId);
            if (!target) return;
            const appointments = (Array.isArray(lyistlaAppointments) ? lyistlaAppointments : [])
                .filter((appointment) => appointment.appointment_date === date)
                .sort((a, b) => String(a.appointment_time).localeCompare(String(b.appointment_time)));
            if (!appointments.length) {
                target.innerHTML = '<div class="empty">No hay reservaciones para hoy.</div>';
                return;
            }
            target.innerHTML = appointments.map((appointment) => {
                const service = data.services.find((item) =>
                    String(item.id) === String(appointment.service_id)
                );
                const status = String(appointment.status || 'pendiente');
                return `
                    <article class="appointment">
                        <div class="appointment-time">${escapeHTML(String(appointment.appointment_time).slice(0, 5))}</div>
                        <div>
                            <div class="item-title">${escapeHTML(appointment.client_name || 'Cliente')}</div>
                            <div class="item-description">${escapeHTML(service?.name || 'Servicio')}</div>
                            <div class="item-description">${escapeHTML(appointment.client_phone || '')}</div>
                        </div>
                        <span class="status ${escapeHTML(status)}">${escapeHTML(status)}</span>
                    </article>
                `;
            }).join('');
        }


        /* =========================================
           36. MOSTRAR SERVICIOS
        ========================================= */

        function renderServices() {

            const target = $('services-list');


            if (data.services.length === 0) {

                target.innerHTML = `

                    <div class="empty">
                        No hay servicios registrados.
                    </div>

                `;

                return;

            }


            target.innerHTML = data.services.map(
                (service) => {

                    return `

                        <article class="item">

                            <div class="item-title">
                                ${escapeHTML(service.name)}
                            </div>

                            <div class="item-description">
                                ${escapeHTML(service.description)}
                            </div>

                            <div class="item-description">
                                ${service.active === false ? 'Oculto en tienda' : 'Visible en tienda'}
                            </div>

                            <div class="item-description">

                                Precio:
                                ${
                                    Number(service.price) > 0
                                        ? money(service.price)
                                        : 'Por confirmar'
                                }

                                ·

                                Duración:
                                ${Number(service.duration)} min

                            </div>

                            <div class="item-actions">

                                <button
                                    class="btn light"
                                    type="button"
                                    data-edit-type="service"
                                    data-edit-id="${escapeHTML(service.id)}"
                                >
                                    Editar
                                </button>

                                <button
                                    class="btn danger"
                                    type="button"
                                    data-delete-type="service"
                                    data-delete-id="${escapeHTML(service.id)}"
                                >
                                    Eliminar
                                </button>

                            </div>

                        </article>

                    `;

                }
            ).join('');

        }


        /* =========================================
           37. MOSTRAR PRODUCTOS
        ========================================= */

        function renderProducts() {

            const target = $('products-list');

            if (!target) return;

            if (data.products.length === 0) {
                target.innerHTML = `
                    <div class="empty">
                        Todavía no hay productos registrados.
                    </div>
                `;
                return;
            }

            target.innerHTML = data.products.map((product) => {

                const photo = product.image_url
                    ? `
                        <img
                            class="product-admin-photo"
                            src="${escapeHTML(product.image_url)}"
                            alt="${escapeHTML(product.name || 'Producto')}"
                            loading="lazy"
                        >
                    `
                    : `
                        <div class="product-admin-photo product-admin-photo-empty">
                            Sin fotografía
                        </div>
                    `;

                return `
                    <article class="item product-admin-card">
                        ${photo}

                        <div class="product-admin-content">
                            <div class="item-title">${escapeHTML(product.name)}</div>

                            <div class="item-description product-admin-description">
                                ${escapeHTML(product.description || 'Sin descripción registrada.')}
                            </div>

                            <div class="product-admin-price">
                                ${money(product.price)}
                            </div>

                            <div class="item-description product-admin-meta">
                                Existencias: ${Number(product.stock || 0)}
                                ·
                                ${product.active === false ? 'Oculto en tienda' : 'Visible en tienda'}
                            </div>

                            <div class="item-actions">
                                <button
                                    class="btn light"
                                    type="button"
                                    data-edit-type="product"
                                    data-edit-id="${escapeHTML(product.id)}"
                                >Editar</button>

                                <button
                                    class="btn danger"
                                    type="button"
                                    data-delete-type="product"
                                    data-delete-id="${escapeHTML(product.id)}"
                                >Eliminar</button>
                            </div>
                        </div>
                    </article>
                `;

            }).join('');

        }


        /* =========================================
           38. MOSTRAR PROMOCIONES
        ========================================= */

        function renderPromotions() {

            const target = $('promotions-list');


            if (data.promotions.length === 0) {

                target.innerHTML = `

                    <div class="empty">
                        No hay promociones registradas.
                    </div>

                `;

                return;

            }


            target.innerHTML = data.promotions.map(
                (promotion) => {

                    return `

                        <article class="item">

                            <div class="item-title">
                                ${escapeHTML(promotion.title)}
                            </div>

                            <div class="item-description">
                                ${escapeHTML(promotion.description)}
                            </div>

                            <div class="item-description">

                                ${escapeHTML(promotion.start)}

                                al

                                ${escapeHTML(promotion.end)}

                                ·

                                ${
                                    promotion.active
                                        ? 'Activa'
                                        : 'Inactiva'
                                }

                            </div>

                            <div class="item-actions">

                                <button
                                    class="btn light"
                                    type="button"
                                    data-edit-type="promotion"
                                    data-edit-id="${escapeHTML(promotion.id)}"
                                >
                                    Editar
                                </button>

                                <button
                                    class="btn danger"
                                    type="button"
                                    data-delete-type="promotion"
                                    data-delete-id="${escapeHTML(promotion.id)}"
                                >
                                    Eliminar
                                </button>

                            </div>

                        </article>

                    `;

                }
            ).join('');

        }


        /* =========================================
           39. MOSTRAR RESUMEN
        ========================================= */

        function renderSummary() {
            const activeServices = data.services.filter((item) => item.active !== false).length;
            const activeProducts = data.products.filter((item) => item.active !== false).length;
            const activePromotions = data.promotions.filter((item) => item.active !== false).length;
            $('business-summary').textContent =
                `${activeServices} servicios visibles · ${activeProducts} productos visibles · ${activePromotions} promociones activas. Los cambios del catálogo se guardan en Supabase.`;
        }


        /* =========================================
           40. MOSTRAR CONFIGURACIÓN
        ========================================= */

        function renderSettings() {

            $('setting-phone').value =
                data.settings.phone || '';

            $('setting-open').value =
                data.settings.open || '09:00';

            $('setting-close').value =
                data.settings.close || '19:00';

            $('setting-reminders').value =
                data.settings.reminders || '';

        }


        /* =========================================
           41. ACTUALIZAR TODO EL PANEL
        ========================================= */

        function renderAll() {

            renderMetrics();

            renderAppointmentList(
                'today-list',
                todayISO()
            );

            renderAppointmentList(
                'agenda-list',
                $('agenda-date').value || todayISO()
            );

            renderServices();

            renderProducts();

            renderPromotions();

            renderSummary();

            renderSettings();

        }


        /* =========================================
           42. FORMULARIOS DINÁMICOS
        ========================================= */

        let editorType = null;

        let editorId = null;


        function fieldHTML(
            name,
            label,
            value = '',
            type = 'text',
            required = false
        ) {

            const escapedValue = escapeHTML(value);

            return `

                <div class="field">

                    <label for="field-${name}">
                        ${escapeHTML(label)}
                    </label>

                    <input
                        id="field-${name}"
                        name="${name}"
                        type="${type}"
                        value="${escapedValue}"
                        ${required ? 'required' : ''}
                    >

                </div>

            `;

        }


        function textareaHTML(
            name,
            label,
            value = ''
        ) {

            return `

                <div class="field">

                    <label for="field-${name}">
                        ${escapeHTML(label)}
                    </label>

                    <textarea
                        id="field-${name}"
                        name="${name}"
                    >${escapeHTML(value)}</textarea>

                </div>

            `;

        }


      
        /* =========================================
           AUDIO EXCLUSIVO EN PREVISUALIZACIÓN
        ========================================= */
        document.addEventListener('play', event => {
            if (!(event.target instanceof HTMLMediaElement)) return;
            document.querySelectorAll('video, audio').forEach(media => {
                if (media !== event.target && !media.paused) media.pause();
            });
        }, true);

        /* =========================================
           42A. RETOQUES Y PREVISUALIZACIÓN
        ========================================= */

        const LYSTLA_VIDEO_PRESETS = [
            { id: 'natural', name: 'Natural', css: 'none' },
            { id: 'beauty', name: 'Piel Suave', css: 'brightness(1.055) contrast(.89) saturate(1.09) blur(.55px)' },
            { id: 'glow', name: 'Color Vivo', css: 'brightness(1.07) contrast(1.07) saturate(1.40)' },
            { id: 'warm', name: 'Champagne Cálido', css: 'sepia(.13) saturate(1.38) brightness(1.045) contrast(1.03)' },
            { id: 'clear', name: 'Color Intenso', css: 'contrast(1.10) saturate(1.65) brightness(1.03)' }
        ];

        function normalizarFiltroVideo(value) {
            return LYSTLA_VIDEO_PRESETS.some((preset) => preset.id === value)
                ? value
                : 'natural';
        }

        function cssFiltroVideo(value) {
            return LYSTLA_VIDEO_PRESETS.find(
                (preset) => preset.id === normalizarFiltroVideo(value)
            ).css;
        }

        let lystlaVideoObjectURL = null;

        function limpiarVistaPreviaLyistla() {
            if (lystlaVideoObjectURL) {
                URL.revokeObjectURL(lystlaVideoObjectURL);
                lystlaVideoObjectURL = null;
            }
        }

        function iniciarVistaPreviaLyistla(type, item) {
            limpiarVistaPreviaLyistla();

            const prefijo = type === 'service' ? 'service' : 'product';
            const input = document.getElementById(`field-${prefijo}-video`);
            const preview = document.getElementById('lystla-video-preview');
            const empty = document.getElementById('lystla-preview-empty');
            const status = document.getElementById('lystla-preview-status');
            const selector = document.getElementById('field-video-filter');

            if (!input || !preview || !selector) return;

            const actualizarFiltro = () => {
                preview.style.setProperty(
                    '--lystla-video-filter',
                    cssFiltroVideo(selector.value)
                );
            };

            const mostrar = (url) => {
                preview.pause();
                preview.removeAttribute('src');
                preview.load();
                if (!url) {
                    preview.hidden = true;
                    empty.hidden = false;
                    status.textContent = '';
                    return;
                }
                preview.src = url;
                preview.hidden = false;
                empty.hidden = true;
                status.textContent = 'Leyendo formato del video...';
                actualizarFiltro();
            };

            preview.addEventListener('loadedmetadata', () => {
                const vertical = preview.videoHeight > preview.videoWidth;
                preview.dataset.orientation = vertical ? 'vertical' : 'horizontal';
                status.textContent = vertical
                    ? 'Formato vertical · video completo, sin recortes.'
                    : 'Formato horizontal · video completo, sin recortes.';
            });

            preview.addEventListener('error', () => {
                status.textContent = 'No se pudo reproducir este video. Verifica que sea MP4 o WEBM compatible.';
            });

            selector.addEventListener('change', actualizarFiltro);

            input.addEventListener('change', () => {
                limpiarVistaPreviaLyistla();
                const archivo = input.files?.[0];
                if (archivo) {
                    lystlaVideoObjectURL = URL.createObjectURL(archivo);
                    mostrar(lystlaVideoObjectURL);
                } else {
                    mostrar(item.video_url || '');
                }
            });

            mostrar(item.video_url || '');
        }


        /* =========================================
           43. ABRIR EDITOR
        ========================================= */

        function openEditor(type, id = null) {

            editorType = type;

            editorId = id;


            const collectionNames = {
                service: 'services',
                product: 'products',
                promotion: 'promotions',
                appointment: 'appointments'
            };


            const collection = data[
                collectionNames[type]
            ];


            if (!collection) {
                return;
            }


            const item = collection.find(
                (entry) => entry.id === id
            ) || {};


            let fields = '';

            let title = '';


            /* =====================================
               01. EDITAR SERVICIO
            ===================================== */

            if (type === 'service') {

                title = id
                    ? 'Editar servicio'
                    : 'Nuevo servicio';


                fields += fieldHTML(
                    'name',
                    'Nombre del servicio',
                    item.name,
                    'text',
                    true
                );


                fields += textareaHTML(
                    'description',
                    'Descripción',
                    item.description
                );


                fields += fieldHTML(
                    'price',
                    'Precio en pesos',
                    item.price ?? 0,
                    'number',
                    true
                );


                fields += fieldHTML(
                    'duration',
                    'Duración en minutos',
                    item.duration ?? 60,
                    'number',
                    true
                );


                                fields += `
                    <div class="field">
                        <label for="field-active">Visibilidad en la tienda</label>
                        <select id="field-active" name="active">
                            <option value="true" ${item.active !== false ? 'selected' : ''}>Visible</option>
                            <option value="false" ${item.active === false ? 'selected' : ''}>Oculto</option>
                        </select>
                    </div>
                `;
                fields += '<details class="media-optional"><summary>Foto y video (opcional)</summary>';

/* =====================================
                   FOTOGRAFÍA DEL SERVICIO
                ===================================== */

                fields += `

                    <div class="field">

                        <label for="field-service-image">
                            Fotografía del servicio
                        </label>

                        <input
                            id="field-service-image"
                            name="service_image"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                        >

                        <p class="small muted">
                            JPG, PNG o WEBP.
                            Hasta 25 MB; se optimiza automáticamente.
                        </p>

                    </div>

                `;


                /* =====================================
                   VIDEO DEL SERVICIO
                ===================================== */

                fields += `

                    <div class="field">

                        <label for="field-service-video">
                            Video demostrativo
                        </label>

                        <input
                            id="field-service-video"
                            name="service_video"
                            type="file"
                            accept="video/mp4,video/webm"
                        >

                        <p class="small muted">
                            MP4 o WEBM.
                            Máximo 30 MB.
                        </p>

                    </div>

                `;


                /* =====================================
                   RETOQUE Y VISTA PREVIA DE VIDEO
                ===================================== */

                fields += `
                    <div class="field full">
                        <label for="field-video-filter">Retoque del video</label>
                        <select id="field-video-filter" name="video_filter">
                            ${LYSTLA_VIDEO_PRESETS.map((preset) => `
                                <option value="${preset.id}"
                                    ${normalizarFiltroVideo(item.video_filter) === preset.id ? 'selected' : ''}>
                                    ${preset.name}
                                </option>
                            `).join('')}
                        </select>
                        <p class="small muted">El retoque cambia la reproducción; no altera el archivo original.</p>
                    </div>
                    <div class="field full" id="lystla-preview-section">
                        <label>Vista previa del video</label>
                        <div class="lystla-preview-wrap">
                            <video id="lystla-video-preview" class="lystla-video-preview"
                                controls playsinline preload="metadata" hidden></video>
                            <div id="lystla-preview-empty" class="small muted">
                                Selecciona un video MP4 o WEBM para previsualizarlo.
                            </div>
                            <div id="lystla-preview-status" class="lystla-preview-status"></div>
                        </div>
                    </div>
                `;


                /* =====================================
                   MOSTRAR FOTOGRAFÍA ACTUAL
                ===================================== */

                if (item.image_url) {

                    fields += `

                        <div class="field">

                            <label>
                                Fotografía actual
                            </label>

                            <img
                                src="${escapeHTML(item.image_url)}"
                                alt="Fotografía del servicio"
                                style="
                                    width: 100%;
                                    max-width: 260px;
                                    height: auto;
                                    border-radius: 12px;
                                "
                            >

                        </div>

                    `;

                }


                /* =====================================
                   MOSTRAR VIDEO ACTUAL
                ===================================== */

                if (item.video_url) {

                    fields += `

                        <div class="field">

                            <label>
                                Video actual
                            </label>

                            <video
                                src="${escapeHTML(item.video_url)}"
                                controls
                                preload="metadata"
                                style="
                                    width: 100%;
                                    max-width: 320px;
                                    border-radius: 12px;
                                "
                            ></video>

                        </div>

                    `;

                }

                fields += '</details>';

            }


            /* =====================================
               02. EDITAR PRODUCTO
            ===================================== */

            if (type === 'product') {

                title = id
                    ? 'Editar producto'
                    : 'Nuevo producto';


                fields += fieldHTML(
                    'name',
                    'Nombre del producto',
                    item.name,
                    'text',
                    true
                );


                fields += textareaHTML(
                    'description',
                    'Descripción',
                    item.description
                );


                fields += fieldHTML(
                    'price',
                    'Precio en pesos',
                    item.price ?? 0,
                    'number',
                    true
                );


                fields += `
                    <div class="field">
                        <label for="field-stock">Cantidad existente</label>
                        <input
                            id="field-stock"
                            name="stock"
                            type="number"
                            min="0"
                            step="1"
                            inputmode="numeric"
                            value="${Number(item.stock || 0)}"
                            required
                        >
                        <p class="small muted">Indica cuántas piezas hay actualmente. Si aumentas la cantidad, se registra una entrada; si la reduces, queda registrado un ajuste en Inventario.</p>
                    </div>
                `;


                                fields += `
                    <div class="field">
                        <label for="field-active">Visibilidad en la tienda</label>
                        <select id="field-active" name="active">
                            <option value="true" ${item.active !== false ? 'selected' : ''}>Visible</option>
                            <option value="false" ${item.active === false ? 'selected' : ''}>Oculto</option>
                        </select>
                    </div>
                `;
                fields += '<details class="media-optional"><summary>Foto y video (opcional)</summary>';

/* =====================================
                   FOTOGRAFÍA DEL PRODUCTO
                ===================================== */

                fields += `

                    <div class="field">

                        <label for="field-product-image">
                            Fotografía del producto
                        </label>

                        <input
                            id="field-product-image"
                            name="product_image"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                        >

                        <p class="small muted">
                            JPG, PNG o WEBP.
                            Hasta 25 MB; se optimiza automáticamente.
                        </p>

                    </div>

                `;


                /* =====================================
                   VIDEO DEL PRODUCTO
                ===================================== */

                fields += `

                    <div class="field">

                        <label for="field-product-video">
                            Video del producto
                        </label>

                        <input
                            id="field-product-video"
                            name="product_video"
                            type="file"
                            accept="video/mp4,video/webm"
                        >

                        <p class="small muted">
                            MP4 o WEBM.
                            Máximo 30 MB.
                        </p>

                    </div>

                `;


                /* =====================================
                   RETOQUE Y VISTA PREVIA DE VIDEO
                ===================================== */

                fields += `
                    <div class="field full">
                        <label for="field-video-filter">Retoque del video</label>
                        <select id="field-video-filter" name="video_filter">
                            ${LYSTLA_VIDEO_PRESETS.map((preset) => `
                                <option value="${preset.id}"
                                    ${normalizarFiltroVideo(item.video_filter) === preset.id ? 'selected' : ''}>
                                    ${preset.name}
                                </option>
                            `).join('')}
                        </select>
                        <p class="small muted">El retoque cambia la reproducción; no altera el archivo original.</p>
                    </div>
                    <div class="field full" id="lystla-preview-section">
                        <label>Vista previa del video</label>
                        <div class="lystla-preview-wrap">
                            <video id="lystla-video-preview" class="lystla-video-preview"
                                controls playsinline preload="metadata" hidden></video>
                            <div id="lystla-preview-empty" class="small muted">
                                Selecciona un video MP4 o WEBM para previsualizarlo.
                            </div>
                            <div id="lystla-preview-status" class="lystla-preview-status"></div>
                        </div>
                    </div>
                `;


                /* =====================================
                   MOSTRAR FOTOGRAFÍA ACTUAL
                ===================================== */

                if (item.image_url) {

                    fields += `

                        <div class="field">

                            <label>
                                Fotografía actual
                            </label>

                            <img
                                src="${escapeHTML(item.image_url)}"
                                alt="Fotografía del producto"
                                style="
                                    width: 100%;
                                    max-width: 260px;
                                    height: auto;
                                    border-radius: 12px;
                                "
                            >

                        </div>

                    `;

                }


                /* =====================================
                   MOSTRAR VIDEO ACTUAL
                ===================================== */

                if (item.video_url) {

                    fields += `

                        <div class="field">

                            <label>
                                Video actual
                            </label>

                            <video
                                src="${escapeHTML(item.video_url)}"
                                controls
                                preload="metadata"
                                style="
                                    width: 100%;
                                    max-width: 320px;
                                    border-radius: 12px;
                                "
                            ></video>

                        </div>

                    `;

                }

                fields += '</details>';

            }


            /* =====================================
               03. EDITAR PROMOCIÓN
               PRECIO Y FOTOGRAFÍA
            ===================================== */

            if (type === 'promotion') {

                title = id
                    ? 'Editar promoción'
                    : 'Nueva promoción';


                fields += fieldHTML(
                    'title',
                    'Título de la promoción',
                    item.title || '',
                    'text',
                    true
                );


                fields += textareaHTML(
                    'description',
                    'Descripción',
                    item.description || ''
                );


                fields += fieldHTML(
                    'promotional_price',
                    'Precio promocional en pesos',
                    item.promotional_price ?? '',
                    'number',
                    false
                );


                fields += `

                    <div class="field">

                        <label for="field-promotion-image">
                            Fotografía de la promoción
                        </label>

                        <input
                            id="field-promotion-image"
                            name="promotion_image"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                        >

                        <p class="small muted">
                            Formatos JPG, PNG o WEBP.
                            Hasta 25 MB; se optimiza automáticamente.
                        </p>

                    </div>

                `;


                if (item.image_url) {

                    fields += `

                        <div class="field">

                            <label>
                                Fotografía actual
                            </label>

                            <img
                                src="${escapeHTML(item.image_url)}"
                                alt="Fotografía de la promoción"
                                style="
                                    width: 100%;
                                    max-width: 260px;
                                    height: auto;
                                    border-radius: 12px;
                                "
                            >

                        </div>

                    `;

                }


                fields += fieldHTML(
                    'start',
                    'Fecha de inicio',
                    item.start || todayISO(),
                    'date',
                    true
                );


                fields += fieldHTML(
                    'end',
                    'Fecha de finalización',
                    item.end || todayISO(),
                    'date',
                    true
                );


                fields += `

                    <div class="field">

                        <label for="field-active">
                            Estado
                        </label>

                        <select
                            id="field-active"
                            name="active"
                        >

                            <option
                                value="true"
                                ${item.active !== false ? 'selected' : ''}
                            >
                                Activa
                            </option>

                            <option
                                value="false"
                                ${item.active === false ? 'selected' : ''}
                            >
                                Inactiva
                            </option>

                        </select>

                    </div>

                `;

            }


            /* =====================================
               04. EDITAR CITA
            ===================================== */

            if (type === 'appointment') {

                title = id
                    ? 'Editar cita'
                    : 'Registrar cita';


                fields += fieldHTML(
                    'client',
                    'Nombre y primer apellido',
                    item.client,
                    'text',
                    true
                );

                fields += fieldHTML(
                    'phone',
                    'Teléfono',
                    item.phone,
                    'tel',
                    true
                );


                fields += `

                    <div class="field">

                        <label for="field-serviceId">
                            Servicio
                        </label>

                        <select
                            id="field-serviceId"
                            name="serviceId"
                            required
                        >

                            <option value="">
                                Seleccionar
                            </option>

                            ${data.services.map((service) => `

                                <option
                                    value="${escapeHTML(service.id)}"
                                    ${
                                        service.id === item.serviceId
                                            ? 'selected'
                                            : ''
                                    }
                                >
                                    ${escapeHTML(service.name)}
                                </option>

                            `).join('')}

                        </select>

                    </div>

                `;


                fields += fieldHTML(
                    'date',
                    'Fecha',
                    item.date || $('agenda-date').value || todayISO(),
                    'date',
                    true
                );


                fields += fieldHTML(
                    'time',
                    'Hora',
                    item.time || '10:00',
                    'time',
                    true
                );


                fields += `

                    <div class="field">

                        <label for="field-status">
                            Estado
                        </label>

                        <select
                            id="field-status"
                            name="status"
                        >

                            <option
                                value="pendiente"
                                ${item.status === 'pendiente' ? 'selected' : ''}
                            >
                                Pendiente
                            </option>

                            <option
                                value="confirmada"
                                ${item.status === 'confirmada' ? 'selected' : ''}
                            >
                                Confirmada
                            </option>

                            <option
                                value="cancelada"
                                ${item.status === 'cancelada' ? 'selected' : ''}
                            >
                                Cancelada
                            </option>

                        </select>

                    </div>

                `;


                fields += textareaHTML(
                    'notes',
                    'Observaciones',
                    item.notes
                );

            }


            /* =====================================
               05. MOSTRAR FORMULARIO
            ===================================== */

            $('editor-title').textContent = title;

            $('editor-fields').innerHTML = fields;

            if (type === 'service' || type === 'product') {
                iniciarVistaPreviaLyistla(type, item);
            }


            $('editor-modal').hidden = false;

        }
 

        /* =========================================
           44. CERRAR EDITOR
        ========================================= */

        function closeEditor() {
            limpiarVistaPreviaLyistla();


            $('editor-modal').hidden = true;

            editorType = null;

            editorId = null;

        }


       
        /* =========================================
           45. GUARDAR FORMULARIO
           LYSTLA - SUPABASE
        ========================================= */

        async function saveEditor(event) {

            event.preventDefault();


            /* =====================================
               01. GUARDAR PROMOCIONES
            ===================================== */

            if (editorType === 'promotion') {

                await guardarPromocionSupabase();

                return;

            }


            /* =====================================
               02. GUARDAR SERVICIOS Y PRODUCTOS
            ===================================== */

            if (
                editorType === 'service' ||
                editorType === 'product'
            ) {

                await guardarCatalogoSupabase();

                return;

            }


            /* =====================================
               03. CONSERVAR GUARDADO DE CITAS
            ===================================== */

            const form = new FormData(
                $('editor-form')
            );


            const values = Object.fromEntries(
                form.entries()
            );


            const collectionNames = {
                service: 'services',
                product: 'products',
                promotion: 'promotions',
                appointment: 'appointments'
            };


            const collection = data[
                collectionNames[editorType]
            ];


            if (!collection) {
                return;
            }


            const existing = collection.find(
                (item) => item.id === editorId
            );


            const record = {
                ...existing,
                ...values,
                id: editorId || generateId()
            };


            /* =====================================
               04. VALIDAR CITA
            ===================================== */

            if (editorType === 'appointment') {

                record.client = record.client
                    .trim()
                    .replace(/\s+/g, ' ');


                if (
                    record.client.split(' ').length < 2
                ) {

                    showToast(
                        'Escribe nombre y primer apellido.'
                    );

                    return;

                }


                const phoneDigits = record.phone.replace(
                    /\D/g,
                    ''
                );


                if (
                    phoneDigits.length < 10 ||
                    phoneDigits.length > 15
                ) {

                    showToast(
                        'Revisa el teléfono.'
                    );

                    return;

                }


                record.phone = phoneDigits;


                if (
                    record.status !== 'cancelada' &&
                    hasConflict(record, editorId)
                ) {

                    showToast(
                        'El horario está ocupado o fuera del horario del salón.'
                    );

                    return;

                }

            }


            /* =====================================
               05. GUARDAR CITA EN NAVEGADOR
            ===================================== */

            if (existing) {

                const index = collection.findIndex(
                    (item) => item.id === editorId
                );

                collection[index] = record;

            } else {

                collection.push(record);

            }


            if (saveData()) {

                closeEditor();

                showToast(
                    'Cambios guardados en este navegador.'
                );

            }

        }


        /* =========================================
           45.1. GUARDAR CATÁLOGO EN SUPABASE
        ========================================= */

        async function guardarCatalogoSupabase() {

            const formulario = $('editor-form');

            const botonGuardar = formulario.querySelector(
                'button[type="submit"]'
            );

            const textoOriginal = botonGuardar
                ? botonGuardar.textContent
                : '';

            const tipo = editorType;

            const esServicio = tipo === 'service';

            const tabla = esServicio
                ? 'lystla_services'
                : 'lystla_products';

            const bucket = esServicio
                ? 'lystla-services'
                : 'lystla-products';

            const coleccion = esServicio
                ? 'services'
                : 'products';

            const prefijo = esServicio
                ? 'service'
                : 'product';

            const archivosNuevos = [];

            let guardadoCorrecto = false;
            let errorActualizacionStock = false;


            if (botonGuardar) {

                botonGuardar.disabled = true;

                botonGuardar.textContent = 'Guardando...';

            }


            try {

                /* =====================================
                   01. OBTENER INFORMACIÓN
                ===================================== */

                const nombre = formulario.elements[
                    'name'
                ].value.trim();

                const descripcion = formulario.elements[
                    'description'
                ].value.trim();

                const precio = Number(
                    formulario.elements['price'].value
                );

                const stockSolicitado = esServicio
                    ? null
                    : Number(formulario.elements['stock'].value);

                let imagen = formulario.elements[
                    `${prefijo}_image`
                ].files[0];

                const video = formulario.elements[
                    `${prefijo}_video`
                ].files[0];


                /* =====================================
                   02. VALIDAR CAMPOS
                ===================================== */

                if (
                    !nombre ||
                    !Number.isFinite(precio) ||
                    precio < 0 ||
                    (!esServicio && (!Number.isInteger(stockSolicitado) || stockSolicitado < 0))
                ) {

                    showToast(
                        'Revisa el nombre y el precio.'
                    );

                    return;

                }


                const registro = {

                    name: nombre,

                    description: descripcion,

                    price: precio,

                    active: formulario.elements['active'].value !== 'false'

                };


                if (esServicio) {

                    const duracion = Number(
                        formulario.elements[
                            'duration'
                        ].value
                    );


                    if (
                        !Number.isInteger(duracion) ||
                        duracion <= 0
                    ) {

                        showToast(
                            'Revisa la duración del servicio.'
                        );

                        return;

                    }


                    registro.duration = duracion;

                } else {
                    // El stock solo cambia mediante el módulo Inventario.
                    // Al crear productos, Supabase asigna existencias iniciales en cero.
                }


                /* =====================================
                   03. VALIDAR ARCHIVOS
                ===================================== */

                const tiposImagen = [
                    'image/jpeg',
                    'image/jpg',
                    'image/png',
                    'image/webp'
                ];

                const extensionImagen = (archivo) => {
                    const extension = String(archivo.name || '').split('.').pop().toLowerCase();
                    return extension === 'jpeg' ? 'jpg' : extension;
                };

                const tipoImagenNormalizado = (archivo) => {
                    const tiposPorExtension = {
                        jpg: 'image/jpeg',
                        png: 'image/png',
                        webp: 'image/webp'
                    };
                    const tipo = String(archivo.type || '').toLowerCase();
                    if (tipo === 'image/jpg') return 'image/jpeg';
                    if (tiposImagen.includes(tipo)) return tipo === 'image/jpg' ? 'image/jpeg' : tipo;
                    if (!tipo || tipo === 'application/octet-stream') {
                        return tiposPorExtension[extensionImagen(archivo)] || '';
                    }
                    return '';
                };

                const tiposVideo = [
                    'video/mp4',
                    'video/webm'
                ];

                async function optimizarImagen(archivo) {
                    if (archivo.size > 25 * 1024 * 1024) {
                        throw new Error('La fotografía original supera 25 MB. Selecciona una imagen más ligera.');
                    }

                    const bitmap = await createImageBitmap(archivo);
                    const maximo = 1600;
                    let escala = Math.min(1, maximo / Math.max(bitmap.width, bitmap.height));
                    let blob = null;

                    for (let intento = 0; intento < 5; intento++) {
                        const canvas = document.createElement('canvas');
                        canvas.width = Math.max(1, Math.round(bitmap.width * escala));
                        canvas.height = Math.max(1, Math.round(bitmap.height * escala));

                        const contexto = canvas.getContext('2d');
                        if (!contexto) {
                            bitmap.close();
                            throw new Error('No se pudo procesar la fotografía en este navegador.');
                        }

                        contexto.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

                        for (let calidad = 0.86; calidad >= 0.54; calidad -= 0.08) {
                            blob = await new Promise(resolve => {
                                canvas.toBlob(resolve, 'image/webp', calidad);
                            });

                            if (blob && blob.size <= 4.5 * 1024 * 1024) {
                                break;
                            }
                        }

                        if (blob && blob.size <= 4.5 * 1024 * 1024) {
                            break;
                        }

                        escala *= 0.8;
                    }

                    bitmap.close();

                    if (!blob || blob.size > 4.5 * 1024 * 1024) {
                        throw new Error('No se pudo reducir la fotografía al tamaño permitido. Prueba con otra imagen.');
                    }

                    const nombreBase = archivo.name.replace(/\.[^.]+$/, '') || 'fotografia';
                    return new File(
                        [blob],
                        nombreBase + '.webp',
                        {
                            type: 'image/webp',
                            lastModified: Date.now()
                        }
                    );
                }


                if (imagen) {

                    const tipoImagen = tipoImagenNormalizado(imagen);

                    if (
                        !tipoImagen ||
                        !['jpg', 'png', 'webp'].includes(extensionImagen(imagen))
                    ) {

                        showToast(
                            'Selecciona una imagen JPG, PNG o WEBP válida. El archivo original puede pesar hasta 25 MB.'
                        );

                        return;

                    }

                }


                if (video) {

                    if (
                        !tiposVideo.includes(video.type) ||
                        video.size > 30 * 1024 * 1024
                    ) {

                        showToast(
                            'El video debe ser MP4 o WEBM, máximo 30 MB.'
                        );

                        return;

                    }

                }


                /* =====================================
                   04. OBTENER REGISTRO ANTERIOR
                ===================================== */

                let registroAnterior = null;


                if (editorId) {

                    const { data: anterior, error } =
                        await supabaseClient
                            .from(tabla)
                            .select('*')
                            .eq('id', editorId)
                            .single();


                    if (error) {

                        throw error;

                    }


                    registroAnterior = anterior;

                }


                /* =====================================
                   05. SUBIR ARCHIVOS
                ===================================== */

                async function subirArchivo(
                    archivo,
                    categoria
                ) {

                    if (!archivo) {

                        return null;

                    }


                    const extensiones = {
                        'image/jpeg': 'jpg',
                        'image/jpg': 'jpg',
                        'image/png': 'png',
                        'image/webp': 'webp',
                        'video/mp4': 'mp4',
                        'video/webm': 'webm'
                    };


                    const extension = extensiones[archivo.type] ||
                        (archivo.type === '' || archivo.type === 'application/octet-stream'
                            ? extensionImagen(archivo)
                            : null);

                    const contentType = extension === 'jpg'
                        ? 'image/jpeg'
                        : extension === 'png'
                            ? 'image/png'
                            : extension === 'webp'
                                ? 'image/webp'
                                : archivo.type;

                    const ruta = `${categoria}/${crypto.randomUUID()}.${extension}`;


                    const { error } =
                        await supabaseClient.storage
                            .from(bucket)
                            .upload(
                                ruta,
                                archivo,
                                {
                                    contentType: contentType,
                                    upsert: false
                                }
                            );


                    if (error) {

                        throw error;

                    }


                    archivosNuevos.push(ruta);


                    const { data: archivoPublico } =
                        supabaseClient.storage
                            .from(bucket)
                            .getPublicUrl(ruta);


                    return archivoPublico.publicUrl;

                }


                if (imagen) {
                    showToast('Optimizando fotografía...');
                    imagen = await optimizarImagen(imagen);
                }

                const nuevaImagen = await subirArchivo(
                    imagen,
                    'images'
                );

                const nuevoVideo = await subirArchivo(
                    video,
                    'videos'
                );


                /* =====================================
                   06. PREPARAR MULTIMEDIA
                ===================================== */

                registro.image_url = nuevaImagen ||
                    registroAnterior?.image_url ||
                    null;

                registro.video_url = nuevoVideo ||
                    registroAnterior?.video_url ||
                    null;

                registro.video_filter = normalizarFiltroVideo(
                    formulario.elements['video_filter']?.value
                );


                /* =====================================
                   07. GUARDAR EN BASE DE DATOS
                ===================================== */

                let resultado;


                if (editorId) {

                    resultado = await supabaseClient
                        .from(tabla)
                        .update(registro)
                        .eq('id', editorId)
                        .select('*')
                        .single();

                } else {

                    resultado = await supabaseClient
                        .from(tabla)
                        .insert(registro)
                        .select('*')
                        .single();

                }


                if (resultado.error) {

                    throw resultado.error;

                }


                guardadoCorrecto = true;

                const registroGuardado = resultado.data;

                if (!esServicio) {
                    const stockAnterior = Number(registroGuardado.stock || 0);

                    if (stockSolicitado > stockAnterior) {
                        const { error: errorStock } = await supabaseClient.rpc(
                            'lystla_register_inventory_movement',
                            {
                                p_product_id: registroGuardado.id,
                                p_movement_type: 'entrada',
                                p_quantity: stockSolicitado - stockAnterior,
                                p_notes: editorId
                                    ? 'Entrada desde edición del producto'
                                    : 'Existencia inicial desde alta del producto'
                            }
                        );

                        if (errorStock) {
                            errorActualizacionStock = true;
                            throw errorStock;
                        }
                    } else if (stockSolicitado < stockAnterior) {
                        const { error: errorStock } = await supabaseClient.rpc(
                            'lystla_register_inventory_movement',
                            {
                                p_product_id: registroGuardado.id,
                                p_movement_type: 'ajuste',
                                p_quantity: stockSolicitado,
                                p_notes: 'Ajuste desde edición del producto'
                            }
                        );

                        if (errorStock) {
                            errorActualizacionStock = true;
                            throw errorStock;
                        }
                    }

                    registroGuardado.stock = stockSolicitado;
                }


                /* =====================================
                   08. ACTUALIZAR DATOS DEL PANEL
                ===================================== */

                const nuevoElemento = {

                    id: registroGuardado.id,

                    name: registroGuardado.name,

                    description:
                        registroGuardado.description || '',

                    price: Number(
                        registroGuardado.price
                    ),

                    image_url:
                        registroGuardado.image_url || '',

                    video_url:
                        registroGuardado.video_url || '',
                    video_filter:
                        normalizarFiltroVideo(registroGuardado.video_filter),

                    active:
                        registroGuardado.active !== false

                };


                if (esServicio) {

                    nuevoElemento.duration =
                        registroGuardado.duration;

                } else {

                    nuevoElemento.stock =
                        Number(registroGuardado.stock || 0);

                }


                const lista = data[coleccion];

                const posicion = lista.findIndex(
                    (item) => item.id === nuevoElemento.id
                );


                if (posicion >= 0) {

                    lista[posicion] = nuevoElemento;

                } else {

                    lista.push(nuevoElemento);

                }


                saveData();

                closeEditor();


                showToast(
                    esServicio
                        ? 'Servicio guardado en Supabase.'
                        : 'Producto guardado en Supabase.'
                );


                /* =====================================
                   09. ELIMINAR ARCHIVOS REEMPLAZADOS
                ===================================== */

                const archivosAnteriores = [];


                function obtenerRutaAnterior(url) {

                    if (!url) {

                        return null;

                    }


                    const marcador =
                        `/storage/v1/object/public/${bucket}/`;


                    if (!url.includes(marcador)) {

                        return null;

                    }


                    return decodeURIComponent(
                        url.split(marcador)[1]
                            .split('?')[0]
                    );

                }


                if (
                    nuevaImagen &&
                    registroAnterior?.image_url
                ) {

                    const rutaAnterior = obtenerRutaAnterior(
                        registroAnterior.image_url
                    );


                    if (rutaAnterior) {

                        archivosAnteriores.push(
                            rutaAnterior
                        );

                    }

                }


                if (
                    nuevoVideo &&
                    registroAnterior?.video_url
                ) {

                    const rutaAnterior = obtenerRutaAnterior(
                        registroAnterior.video_url
                    );


                    if (rutaAnterior) {

                        archivosAnteriores.push(
                            rutaAnterior
                        );

                    }

                }


                if (archivosAnteriores.length > 0) {

                    const { error: errorEliminar } =
                        await supabaseClient.storage
                            .from(bucket)
                            .remove(archivosAnteriores);


                    if (errorEliminar) {

                        console.error(
                            'No se pudieron eliminar los archivos anteriores:',
                            errorEliminar
                        );

                        showToast(
                            'Registro guardado. No se pudieron eliminar algunos archivos anteriores.'
                        );

                    }

                }

            } catch (error) {

                console.error(
                    'Error al guardar catálogo Lyistla:',
                    error
                );


                /* =====================================
                   10. LIMPIAR ARCHIVOS NUEVOS
                   SI FALLA EL GUARDADO
                ===================================== */

                if (
                    !guardadoCorrecto &&
                    archivosNuevos.length > 0
                ) {

                    const { error: errorLimpieza } =
                        await supabaseClient.storage
                            .from(bucket)
                            .remove(archivosNuevos);


                    if (errorLimpieza) {

                        console.error(
                            'Error al limpiar archivos:',
                            errorLimpieza
                        );

                    }

                }


                showToast(
                    errorActualizacionStock
                        ? 'Producto guardado, pero no se pudo actualizar la cantidad. Revisa el módulo Inventario.'
                        : guardadoCorrecto
                            ? 'Registro guardado. Revisa la actualización del panel.'
                            : 'No fue posible guardar. Revisa la consola.'
                );

            } finally {

                if (botonGuardar) {

                    botonGuardar.disabled = false;

                    botonGuardar.textContent = textoOriginal;

                }

            }

        }



        /* =========================================
           46. ELIMINAR REGISTROS
        ========================================= */

        async function deleteRecord(type, id) {
            const tables = {
                service: ['lystla_services', 'lystla-services', 'services'],
                product: ['lystla_products', 'lystla-products', 'products'],
                promotion: ['lystla_promotions', 'lystla-promotions', 'promotions']
            };
            const config = tables[type];
            if (!config) return;

            if (type === 'service') {
                const { data: linkedAppointments, error: linkedError } = await supabaseClient
                    .from('lystla_appointments')
                    .select('id')
                    .eq('service_id', id)
                    .limit(1);
                if (linkedError) {
                    showToast('No se pudo comprobar si el servicio tiene reservaciones.');
                    return;
                }
                if (linkedAppointments && linkedAppointments.length) {
                    showToast('Este servicio tiene reservaciones. Ocúltalo en lugar de eliminarlo.');
                    return;
                }
            }

            const [table, bucket, collection] = config;
            const record = data[collection].find(item => item.id === id);

            if (type === 'product') {
                if (!confirm('¿Dar de baja este producto? Desaparecerá del catálogo y del inventario activo, pero se conservarán sus movimientos históricos.')) return;
                try {
                    const { data: updated, error } = await supabaseClient
                        .from(table)
                        .update({ active: false, updated_at: new Date().toISOString() })
                        .eq('id', id)
                        .eq('active', true)
                        .select('id');
                    if (error) throw error;
                    if (!updated || updated.length === 0) {
                        throw new Error('No se pudo dar de baja el producto. Revisa los permisos de Supabase.');
                    }
                    data.products = data.products.filter(item => item.id !== id);
                    saveData();
                    showToast('Producto dado de baja. Su historial de inventario se conservó.');
                } catch (error) {
                    console.error('No se pudo dar de baja el producto:', error);
                    alert('No se pudo dar de baja: ' + (error.message || error));
                }
                return;
            }

            if (!confirm('¿Eliminar definitivamente este registro de Supabase?')) return;
            try {
                const { data: deleted, error } = await supabaseClient
                    .from(table).delete().eq('id', id).select('id');
                if (error) throw error;
                if (!deleted || deleted.length === 0) {
                    throw new Error('Supabase no autorizó la eliminación. Revisa las políticas RLS de DELETE.');
                }
                data[collection] = data[collection].filter(item => item.id !== id);
                saveData();
                const media = [record?.image_url, record?.video_url].filter(Boolean);
                const paths = media.flatMap(url => {
                    const prefix = `/storage/v1/object/public/${bucket}/`;
                    const index = url.indexOf(prefix);
                    return index < 0 ? [] : [decodeURIComponent(url.slice(index + prefix.length).split('?')[0])];
                });
                if (paths.length) {
                    const { error: storageError } = await supabaseClient.storage.from(bucket).remove(paths);
                    if (storageError) {
                        console.warn('Registro eliminado; archivos pendientes de limpiar:', storageError);
                        showToast('Registro eliminado; no se pudieron borrar todos sus archivos.');
                        return;
                    }
                }
                showToast('Registro eliminado definitivamente.');
            } catch (error) {
                console.error('No se pudo eliminar en Supabase:', error);
                alert('No se pudo eliminar: ' + (error.message || error));
            }
        }


        /* =========================================
           47. GUARDAR CONFIGURACIÓN
        ========================================= */

        async function saveSettings(event) {

            event.preventDefault();

            const open = $('setting-open').value;
            const close = $('setting-close').value;
            const phone = $('setting-phone').value.trim();
            const reminders = $('setting-reminders').value.trim();

            if (!open || !close || open >= close) {
                showToast('Revisa el horario de apertura y cierre.');
                return;
            }

            if (phone && !/^[0-9+() -]{10,20}$/.test(phone)) {
                showToast('Revisa el número de WhatsApp del salón.');
                return;
            }

            const submit = $('settings-form').querySelector('button[type="submit"]');
            if (submit) submit.disabled = true;

            try {
                const { error } = await supabaseClient.rpc('lystla_save_business_settings', {
                    p_phone: phone,
                    p_open: open,
                    p_close: close,
                    p_reminders: reminders
                });

                if (error) throw error;

                data.settings = { phone, open, close, reminders };
                showToast('Configuración guardada en Supabase.');
            } catch (error) {
                console.error('No se pudo guardar la configuración del salón:', error);
                showToast('No se pudo guardar: ' + (error.message || error));
            } finally {
                if (submit) submit.disabled = false;
            }

        }


        /* =========================================
           48. EVENTOS DE NAVEGACIÓN
        ========================================= */

        document.querySelectorAll(
            '[data-tab]'
        ).forEach((button) => {

            button.addEventListener('click', () => {

                showTab(button.dataset.tab);

            });

        });


        /* =========================================
           49. EVENTOS DE BOTONES
        ========================================= */

        document.addEventListener('click', (event) => {

            const newButton = event.target.closest(
                '[data-new]'
            );


            if (newButton) {

                openEditor(
                    newButton.dataset.new
                );

                return;

            }


            const editButton = event.target.closest(
                '[data-edit-type]'
            );


            if (editButton) {

                openEditor(
                    editButton.dataset.editType,
                    editButton.dataset.editId
                );

                return;

            }


            const deleteButton = event.target.closest(
                '[data-delete-type]'
            );


            if (deleteButton) {

                deleteRecord(
                    deleteButton.dataset.deleteType,
                    deleteButton.dataset.deleteId
                );

            }

        });


        /* =========================================
           50. EVENTOS DE FORMULARIOS
        ========================================= */

        $('editor-form').addEventListener(
            'submit',
            saveEditor
        );


        $('settings-form').addEventListener(
            'submit',
            saveSettings
        );


        $('agenda-date').addEventListener(
            'change',
            () => {

                renderAppointmentList(
                    'agenda-list',
                    $('agenda-date').value
                );

            }
        );


        /* =========================================
           51. CERRAR VENTANAS
        ========================================= */

        $('close-editor').onclick = closeEditor;

        $('cancel-editor').onclick = closeEditor;


        $('editor-modal').addEventListener(
            'click',
            (event) => {

                if (event.target.id === 'editor-modal') {

                    closeEditor();

                }

            }
        );


        document.addEventListener(
            'keydown',
            (event) => {

                if (event.key === 'Escape') {

                    closeEditor();

                }

            }
        );


        /* =========================================
           52. INICIAR PANEL
        ========================================= */

        $('agenda-date').value = todayISO();

        showTab('dashboard');

        /* =========================================
           53. SUPABASE - CONEXIÓN Y ACCESO
        ========================================= */

        const SUPABASE_URL =
            'https://nwbkczxzgjsdwdnnizao.supabase.co';

        const SUPABASE_ANON_KEY =
            'sb_publishable_kIATMLB1KuEd9wpMT2eFDA_Z5w0uWen';

        const supabaseClient = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_ANON_KEY
        );

        async function cargarConfiguracionSupabase() {
            const [settingsResult, hoursResult] = await Promise.all([
                supabaseClient.from('lystla_business_settings')
                    .select('phone, reminders')
                    .eq('setting_key', 'main')
                    .maybeSingle(),
                supabaseClient.from('lystla_business_hours')
                    .select('day_of_week, is_open, opening_time, closing_time')
                    .eq('is_open', true)
                    .order('day_of_week')
            ]);

            if (settingsResult.error) throw settingsResult.error;
            if (hoursResult.error) throw hoursResult.error;

            const firstOpenDay = (hoursResult.data || [])[0];

            data.settings = {
                phone: settingsResult.data?.phone || '',
                open: firstOpenDay?.opening_time
                    ? String(firstOpenDay.opening_time).slice(0, 5)
                    : '09:00',
                close: firstOpenDay?.closing_time
                    ? String(firstOpenDay.closing_time).slice(0, 5)
                    : '19:00',
                reminders: settingsResult.data?.reminders || '12:00, 20:00'
            };

            renderSettings();
        }

        function lyistlaBusinessOpenMinutes() {
            return lyistlaMinutes(data.settings.open || '09:00');
        }

        function lyistlaBusinessCloseMinutes() {
            return lyistlaMinutes(data.settings.close || '19:00');
        }

        
        /* =========================================
           54. SUPABASE - CARGAR PROMOCIONES
        ========================================= */

        async function cargarPromocionesSupabase() {

            try {

                const { data: promociones, error } =
                    await supabaseClient
                        .from('lystla_promotions')
                        .select('*')
                        .order('created_at', {
                            ascending: false
                        });

                if (error) {

                    console.error(
                        'Error al cargar promociones:',
                        error
                    );

                    showToast(
                        'No fue posible cargar las promociones.'
                    );

                    return false;

                }

                data.promotions = (promociones || []).map(
                    (promocion) => {

                        return {

                            id: promocion.id,

                            title: promocion.title,

                            description:
                                promocion.description || '',

                            promotional_price:
                                promocion.promotional_price,

                            image_url:
                                promocion.image_url || '',

                            start:
                                promocion.start_date,

                            end:
                                promocion.end_date,

                            active:
                                promocion.active

                        };

                    }
                );

                renderPromotions();

                renderSummary();

                return true;

            } catch (error) {

                console.error(
                    'Error de conexión con promociones:',
                    error
                );

                showToast(
                    'Error de conexión con promociones.'
                );

                return false;

            }

        }


        let sessionCheck = 0;

        function showLogin(message = 'Inicia sesión para continuar.') {

            $('admin-shell').hidden = true;
            $('login-screen').hidden = false;
            $('login-message').textContent = message;
            $('login-form').hidden = false;
            $('password-recovery-form').hidden = true;
            $('recovery-new-password').value = '';
            $('recovery-confirm-password').value = '';
            $('recovery-error').hidden = true;

        }

        function showProtectedAdmin() {

            $('login-screen').hidden = true;
            $('admin-shell').hidden = false;

        }

        async function checkAdminSession() {

            const checkId = ++sessionCheck;

            $('admin-shell').hidden = true;
            $('login-screen').hidden = false;
            $('login-form').hidden = true;
            $('login-message').textContent = 'Verificando permisos...';

            try {

                const { data: userData, error: userError } =
                    await Promise.race([
                        supabaseClient.auth.getUser(),
                        new Promise((resolve, reject) => {
                            setTimeout(
                                () => reject(new Error('La verificación de sesión tardó demasiado. Comprueba tu conexión e intenta nuevamente.')),
                                12000
                            );
                        })
                    ]);

                if (checkId !== sessionCheck) {
                    return;
                }

                if (userError || !userData.user) {
                    showLogin();
                    return;
                }

                const { data: admin, error: adminError } =
                    await supabaseClient
                        .from('lystla_admins')
                        .select('user_id, full_name, role, active')
                        .eq('user_id', userData.user.id)
                        .eq('active', true)
                        .maybeSingle();

                if (checkId !== sessionCheck) {
                    return;
                }

                if (adminError) {
                    showLogin('No fue posible verificar permisos. Intenta nuevamente.');
                    return;
                }

                if (!admin || !['owner', 'admin'].includes(admin.role)) {
                    await supabaseClient.auth.signOut();
                    showLogin('Esta cuenta no tiene autorización administrativa.');
                    return;
                }

                       showProtectedAdmin();

        await cargarConfiguracionSupabase();
        await cargarPromocionesSupabase();

        await cargarCatalogoSupabase();
        await lyistlaLoadAppointments();

            } catch (error) {

                if (checkId === sessionCheck) {
                    showLogin('Error de conexión. Revisa internet e intenta nuevamente.');
                }

            }

        }

        document.querySelectorAll('[data-password-toggle]').forEach((toggle) => {
            const input = document.getElementById(toggle.dataset.passwordToggle);
            if (!input) return;

            // Evita que Android WebView quite el foco del campo al tocar el botón.
            toggle.addEventListener('pointerdown', (event) => {
                event.preventDefault();
            });

            toggle.addEventListener('click', () => {
                const visible = input.type === 'password';
                const start = input.selectionStart;
                const end = input.selectionEnd;

                input.type = visible ? 'text' : 'password';
                toggle.textContent = visible ? 'Ocultar' : 'Mostrar';
                toggle.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
                toggle.setAttribute('aria-pressed', String(visible));

                input.focus({ preventScroll: true });
                try {
                    if (typeof start === 'number' && typeof end === 'number') {
                        input.setSelectionRange(start, end);
                    }
                } catch (_) {}
            });
        });

        $('login-form').addEventListener('submit', async (event) => {

            event.preventDefault();

            const button = $('login-submit');
            const errorLabel = $('login-error');

            button.disabled = true;
            errorLabel.hidden = true;

            const email = $('login-email').value.trim();
            const password = $('login-password').value;

            try {

                const { error } = await supabaseClient.auth.signInWithPassword({
                    email: email,
                    password: password
                });

                if (error) {
                    console.error('Error real de inicio de sesión Supabase:', error);
                    errorLabel.textContent = 'Supabase: ' + (error.message || 'Error de autenticación') + (error.code ? ' (' + error.code + ')' : '');
                    errorLabel.hidden = false;
                    return;
                }

                $('login-password').value = '';
                await checkAdminSession();

            } catch (error) {

                errorLabel.textContent = 'Error de conexión con Supabase.';
                errorLabel.hidden = false;

            } finally {

                button.disabled = false;

            }

        });

        $('request-password-reset').addEventListener('click', async () => {
            const email = $('login-email').value.trim();
            const errorLabel = $('login-error');
            errorLabel.hidden = true;

            if (!email) {
                errorLabel.textContent = 'Escribe primero el correo de tu cuenta.';
                errorLabel.hidden = false;
                $('login-email').focus();
                return;
            }

            const button = $('request-password-reset');
            button.disabled = true;
            try {
                const redirectTo = window.location.origin + window.location.pathname + '?recovery=1';
                const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
                if (error) throw error;
                errorLabel.textContent = 'Si el correo está registrado, recibirás un enlace para crear una nueva contraseña. Revisa también spam.';
                errorLabel.hidden = false;
            } catch (error) {
                console.error('Error al solicitar recuperación de contraseña:', error);
                errorLabel.textContent = 'No se pudo enviar el enlace: ' + (error.message || 'Error de recuperación');
                errorLabel.hidden = false;
            } finally {
                button.disabled = false;
            }
        });

        $('password-recovery-form').addEventListener('submit', async (event) => {
            event.preventDefault();
            const password = $('recovery-new-password').value;
            const confirmation = $('recovery-confirm-password').value;
            const errorLabel = $('recovery-error');
            const button = $('save-recovery-password');
            errorLabel.hidden = true;

            if (password.length < 8) {
                errorLabel.textContent = 'La contraseña debe tener al menos 8 caracteres.';
                errorLabel.hidden = false;
                return;
            }
            if (password !== confirmation) {
                errorLabel.textContent = 'Las contraseñas no coinciden.';
                errorLabel.hidden = false;
                return;
            }

            button.disabled = true;
            try {
                const { error } = await supabaseClient.auth.updateUser({ password });
                if (error) throw error;
                await supabaseClient.auth.signOut();
                $('recovery-new-password').value = '';
                $('recovery-confirm-password').value = '';
                $('password-recovery-form').hidden = true;
                showLogin('Contraseña actualizada. Ya puedes iniciar sesión.');
            } catch (error) {
                console.error('Error al actualizar contraseña:', error);
                errorLabel.textContent = 'No se pudo actualizar la contraseña: ' + (error.message || 'Enlace vencido o inválido');
                errorLabel.hidden = false;
            } finally {
                button.disabled = false;
            }
        });

        $('logout-button').addEventListener('click', async () => {

            ++sessionCheck;
            $('admin-shell').hidden = true;

            await supabaseClient.auth.signOut();

            showLogin('Sesión cerrada.');

        });

        supabaseClient.auth.onAuthStateChange((event) => {

            if (event === 'PASSWORD_RECOVERY') {
                $('login-screen').hidden = false;
                $('admin-shell').hidden = true;
                $('login-form').hidden = true;
                $('password-recovery-form').hidden = false;
                $('login-message').textContent = 'Crea una nueva contraseña para tu cuenta.';
            }

            if (event === 'SIGNED_OUT') {
                ++sessionCheck;
                showLogin();
            }

        });

        
        /* =========================================
           55. SUPABASE - GUARDAR PROMOCIONES
        ========================================= */

        async function guardarPromocionSupabase() {

            const botonGuardar = document.querySelector(
                '#editor-form button[type="submit"]'
            );

            const textoOriginal = botonGuardar.textContent;

            let rutaImagenNueva = null;

            let registroGuardado = false;

            botonGuardar.disabled = true;

            botonGuardar.textContent = 'Guardando...';


            try {

                /* =====================================
                   01. OBTENER DATOS DEL FORMULARIO
                ===================================== */

                const formulario = $('editor-form');

                const titulo = formulario.elements[
                    'title'
                ].value.trim();

                const descripcion = formulario.elements[
                    'description'
                ].value.trim();

                const precioTexto = formulario.elements[
                    'promotional_price'
                ].value.trim();

                const inicio = formulario.elements[
                    'start'
                ].value;

                const fin = formulario.elements[
                    'end'
                ].value;

                const activa = formulario.elements[
                    'active'
                ].value === 'true';

                const archivo = formulario.elements[
                    'promotion_image'
                ].files[0];


                /* =====================================
                   02. VALIDAR INFORMACIÓN                ===================================== */

                if (
                    !titulo ||
                    !inicio ||
                    !fin ||
                    fin < inicio
                ) {

                    showToast(
                        'Revisa el título y las fechas.'
                    );

                    return;

                }


                const precio = precioTexto === ''
                    ? null
                    : Number(precioTexto);


                if (
                    precio !== null &&
                    (
                        !Number.isFinite(precio) ||
                        precio < 0
                    )
                ) {

                    showToast(
                        'El precio promocional no es válido.'
                    );

                    return;

                }


                /* =====================================
                   03. VALIDAR FOTOGRAFÍA
                ===================================== */

                if (archivo) {

                    const formatosPermitidos = [
                        'image/jpeg',
                        'image/png',
                        'image/webp'
                    ];

                    if (
                        !formatosPermitidos.includes(
                            archivo.type
                        )
                    ) {

                        showToast(
                            'Utiliza una fotografía JPG, PNG o WEBP.'
                        );

                        return;

                    }


                    if (
                        archivo.size > 5 * 1024 * 1024
                    ) {

                        showToast(
                            'La fotografía supera los 5 MB.'
                        );

                        return;

                    }

                }


                /* =====================================
                   04. CONSULTAR PROMOCIÓN ANTERIOR
                ===================================== */

                const promocionAnterior = data.promotions.find(
                    (promocion) => {

                        return promocion.id === editorId;

                    }
                );

                let imagenURL =
                    promocionAnterior?.image_url || null;


                /* =====================================
                   05. SUBIR NUEVA FOTOGRAFÍA
                ===================================== */

                if (archivo) {

                    const extensiones = {
                        'image/jpeg': 'jpg',
                        'image/png': 'png',
                        'image/webp': 'webp'
                    };

                    const extension = extensiones[
                        archivo.type
                    ];

                    const nombreArchivo =
                        `${crypto.randomUUID()}.${extension}`;

                    rutaImagenNueva = nombreArchivo;


                    const { error: errorImagen } =
                        await supabaseClient.storage
                            .from('lystla-promotions')
                            .upload(
                                rutaImagenNueva,
                                archivo,
                                {
                                    contentType: archivo.type,
                                    upsert: false
                                }
                            );


                    if (errorImagen) {

                        throw errorImagen;

                    }


                    const { data: imagenPublica } =
                        supabaseClient.storage
                            .from('lystla-promotions')
                            .getPublicUrl(
                                rutaImagenNueva
                            );


                    imagenURL = imagenPublica.publicUrl;

                }


                /* =====================================
                   06. PREPARAR REGISTRO
                ===================================== */

                const registro = {

                    title: titulo,

                    description: descripcion,

                    promotional_price: precio,

                    image_url: imagenURL,

                    start_date: inicio,

                    end_date: fin,

                    active: activa

                };


                /* =====================================
                   07. GUARDAR EN SUPABASE
                ===================================== */

                let resultado;


                if (editorId) {

                    resultado = await supabaseClient
                        .from('lystla_promotions')
                        .update(registro)
                        .eq('id', editorId)
                        .select('id')
                        .single();

                } else {

                    resultado = await supabaseClient
                        .from('lystla_promotions')
                        .insert(registro)
                        .select('id')
                        .single();

                }


                if (resultado.error) {

                    throw resultado.error;

                }


                registroGuardado = true;


                /* =====================================
                   08. ACTUALIZAR PANEL
                ===================================== */

                closeEditor();

                const cargaCorrecta =
                    await cargarPromocionesSupabase();


                if (cargaCorrecta) {

                    showToast(
                        'Promoción guardada en Supabase.'
                    );

                } else {

                    showToast(
                        'Promoción guardada. Actualiza la lista.'
                    );

                }


                /* =====================================
                   09. ELIMINAR FOTOGRAFÍA REEMPLAZADA
                ===================================== */

                if (
                    archivo &&
                    promocionAnterior?.image_url &&
                    promocionAnterior.image_url !== imagenURL
                ) {

                    const urlAnterior =
                        promocionAnterior.image_url;

                    const marcador =
                        '/storage/v1/object/public/lystla-promotions/';


                    if (urlAnterior.includes(marcador)) {

                        const rutaAnterior = decodeURIComponent(
                            urlAnterior
                                .split(marcador)[1]
                                .split('?')[0]
                        );


                        const { error: errorEliminar } =
                            await supabaseClient.storage
                                .from('lystla-promotions')
                                .remove([
                                    rutaAnterior
                                ]);


                        if (errorEliminar) {

                            console.error(
                                'Error al eliminar fotografía anterior:',
                                errorEliminar
                            );

                            showToast(
                                'Promoción guardada. No se pudo eliminar la fotografía anterior.'
                            );

                        }

                    }

                }

            } catch (error) {

                console.error(
                    'Error al guardar promoción:',
                    error
                );


                /* =====================================
                   10. LIMPIAR FOTO SI FALLÓ GUARDADO
                ===================================== */

                if (
                    rutaImagenNueva &&
                    !registroGuardado
                ) {

                    const { error: errorLimpieza } =
                        await supabaseClient.storage
                            .from('lystla-promotions')
                            .remove([
                                rutaImagenNueva
                            ]);


                    if (errorLimpieza) {

                        console.error(
                            'No se pudo limpiar la fotografía:',
                            errorLimpieza
                        );

                    }

                }


                if (registroGuardado) {

                    showToast(
                        'Promoción guardada. Revisa la actualización del panel.'
                    );

                } else {

                    showToast(
                        'No fue posible guardar la promoción.'
                    );

                }

            } finally {

                botonGuardar.disabled = false;

                botonGuardar.textContent = textoOriginal;

            }

        }

       
        /* =========================================
           56. CARGAR SERVICIOS Y PRODUCTOS
               DESDE SUPABASE
        ========================================= */

        async function cargarCatalogoSupabase() {

            try {

                /* =====================================
                   01. CONSULTAR SERVICIOS
                ===================================== */

                const resultadoServicios =
                    await supabaseClient
                        .from('lystla_services')
                        .select('*')
                        .order('created_at', {
                            ascending: false
                        });


                if (resultadoServicios.error) {

                    throw resultadoServicios.error;

                }


                /* =====================================
                   02. CONSULTAR PRODUCTOS
                ===================================== */

                const resultadoProductos =
                    await supabaseClient
                        .from('lystla_products')
                        .select('*')
                        .eq('active', true)
                        .order('created_at', {
                            ascending: false
                        });


                if (resultadoProductos.error) {

                    throw resultadoProductos.error;

                }


                /* =====================================
                   03. PREPARAR SERVICIOS
                ===================================== */

                data.services = (
                    resultadoServicios.data || []
                ).map((servicio) => {

                    return {

                        id: servicio.id,

                        name: servicio.name,

                        description:
                            servicio.description || '',

                        price: Number(
                            servicio.price
                        ),

                        duration:
                            servicio.duration,

                        image_url:
                            servicio.image_url || '',

                        video_url:
                            servicio.video_url || '',
                        video_filter:
                            normalizarFiltroVideo(servicio.video_filter),

                        active:
                            servicio.active !== false

                    };

                });


                /* =====================================
                   04. PREPARAR PRODUCTOS
                ===================================== */

                data.products = (
                    resultadoProductos.data || []
                ).map((producto) => {

                    return {

                        id: producto.id,

                        name: producto.name,

                        description:
                            producto.description || '',

                        price: Number(
                            producto.price
                        ),

                        stock:
                            producto.stock,

                        image_url:
                            producto.image_url || '',

                        video_url:
                            producto.video_url || '',
                        video_filter:
                            normalizarFiltroVideo(producto.video_filter),

                        active:
                            producto.active !== false

                    };

                });


                /* =====================================
                   05. ACTUALIZAR ADMINISTRADOR
                ===================================== */

                renderServices();

                renderProducts();

                renderSummary();


                console.log(
                    'Servicios cargados:',
                    data.services.length
                );

                console.log(
                    'Productos cargados:',
                    data.products.length
                );


                return true;

            } catch (error) {

                console.error(
                    'Error al cargar catálogo de Lyistla:',
                    error
                );

                showToast(
                    'No fue posible cargar servicios y productos.'
                );


                return false;

            }

        }
 
    


        /* LYISTLA: agenda unificada; solicitudes pendientes bloquean desde Supabase */
        const lyistlaDayInput=document.getElementById('lyistla-calendar-day');
        const lyistlaDateFormatter=new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
        function lyistlaReadableDate(date){
            const [y,m,d]=String(date).split('-').map(Number);
            if(!y||!m||!d)return String(date||'');
            const text=lyistlaDateFormatter.format(new Date(Date.UTC(y,m-1,d)));
            return text.charAt(0).toUpperCase()+text.slice(1);
        }
        function lyistlaTimeLabel(value){
            const [h,m]=String(value).slice(0,5).split(':').map(Number);
            return `${h%12||12}:${String(m).padStart(2,'0')} ${h>=12?'p. m.':'a. m.'}`;
        }
        function lyistlaDayShift(value,days){
            const [y,m,d]=value.split('-').map(Number);
            return new Date(Date.UTC(y,m-1,d+days)).toISOString().slice(0,10);
        }
        function lyistlaLocalToday(){
            const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
            const get=k=>parts.find(p=>p.type===k)?.value;
            return `${get('year')}-${get('month')}-${get('day')}`;
        }
        function lyistlaMinutes(t){const [h,m]=String(t).slice(0,5).split(':').map(Number);return h*60+m;}
        function lyistlaClock(minutes){return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;}
        const lyistlaActiveStatus=a=>!['cancelada','cancelado','rechazada'].includes(String(a.status).toLowerCase());
        function lyistlaClientWhatsApp(a,message){
            let digits=String(a.client_phone||'').replace(/\D/g,'');
            if(digits.length===10)digits='52'+digits;
            if(digits.length<11||digits.length>15){alert('El teléfono de este cliente no es válido.');return;}
            window.open('https://wa.me/'+digits+'?text='+encodeURIComponent(message),'_blank','noopener,noreferrer');
        }
        function lyistlaServiceName(a){
            return data.services.find(s=>String(s.id)===String(a.service_id))?.name||'tu servicio';
        }
        function lyistlaAppointmentText(a){
            return `${lyistlaReadableDate(a.appointment_date)} a las ${lyistlaTimeLabel(a.appointment_time)}`;
        }
        function lyistlaIsSpecial(a){
            const t=lyistlaMinutes(a.appointment_time),dur=Number(a.duration_minutes||30);
            return new Date(`${a.appointment_date}T12:00:00Z`).getUTCDay()===0 || t<lyistlaBusinessOpenMinutes() || t+dur>lyistlaBusinessCloseMinutes() || String(a.notes||'').includes('[HORARIO ESPECIAL]');
        }
        lyistlaDayInput.value=lyistlaLocalToday();
        let lyistlaAppointments=[];
        let lyistlaBlocks=[];
        let lyistlaDayAppointments=[];
        let lyistlaDayRequest=0;
        async function lyistlaLoadAppointments(){
            const target=document.getElementById('lyistla-live-agenda');
            if(!target)return;
            target.textContent='Consultando citas...';
            const today = lyistlaLocalToday();
            const {data:items,error}=await supabaseClient.from('lystla_appointments')
                .select('id,client_name,client_phone,appointment_date,appointment_time,duration_minutes,status,notes,service_id,staff_id,chair_id')
                .gte('appointment_date',lyistlaDayShift(today,-365))
                .lte('appointment_date',lyistlaDayShift(today,365))
                .order('appointment_date',{ascending:true}).order('appointment_time',{ascending:true}).limit(500);
            if(error){target.textContent='Error al consultar agenda: '+error.message;return;}
            lyistlaAppointments=items||[];
            renderMetrics();
            renderAppointmentList('today-list', lyistlaLocalToday());
            await lyistlaLoadDay();
        }
        function lyistlaAddButton(parent,label,handler){
            const b=document.createElement('button');b.type='button';b.className='btn light';
            b.textContent=label;b.style.cssText='font-size:12px;padding:7px 10px;margin:3px 6px 3px 0';
            b.addEventListener('click',async()=>{b.disabled=true;try{await handler();}finally{b.disabled=false;}});
            parent.appendChild(b);return b;
        }
        function lyistlaFreeAlternatives(a){
            const duration=Number(a.duration_minutes||30);
            const occupied=lyistlaDayAppointments.filter(x=>x.id!==a.id&&lyistlaActiveStatus(x));
            const sunday=new Date(`${a.appointment_date}T12:00:00Z`).getUTCDay()===0;
            if(sunday)return [];
            const times=[];
            const opening = lyistlaBusinessOpenMinutes();
            const closing = lyistlaBusinessCloseMinutes();
            for(let m=opening;m+duration<=closing;m+=30){
                if(a.appointment_date===lyistlaLocalToday()){
                    const now=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Mexico_City',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());
                    if(m<=lyistlaMinutes(now))continue;
                }
                const conflicts=occupied.some(x=>m<lyistlaMinutes(x.appointment_time)+Number(x.duration_minutes||30)&&m+duration>lyistlaMinutes(x.appointment_time))
                    ||lyistlaBlocks.some(x=>m<lyistlaMinutes(x.end_time)&&m+duration>lyistlaMinutes(x.start_time));
                if(!conflicts)times.push(lyistlaTimeLabel(lyistlaClock(m)));
                if(times.length===4)break;
            }
            return times;
        }
        function lyistlaRenderAppointment(a){
            const card=document.createElement('div');card.id='lyistla-cita-'+a.id;
            card.style.cssText='border:1px solid #d8c8ca;border-radius:10px;padding:12px;margin:9px 0;background:#fff';
            const title=document.createElement('div');title.style.cssText='font-weight:600;line-height:1.5';
            title.textContent=`${lyistlaReadableDate(a.appointment_date)} · ${lyistlaTimeLabel(a.appointment_time)} · ${a.client_name}`;
            card.appendChild(title);
            const detail=document.createElement('div');detail.style.cssText='font-size:13px;margin:5px 0';
            detail.textContent=`${lyistlaServiceName(a)} · ${a.duration_minutes} min · ${a.status}${lyistlaIsSpecial(a)?' · HORARIO ESPECIAL':''}`;
            card.appendChild(detail);
            if(a.notes){const notes=document.createElement('div');notes.style.cssText='font-size:12px;opacity:.75;margin:4px 0';notes.textContent=a.notes;card.appendChild(notes);}
            const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:6px';
            const isCancelled=!lyistlaActiveStatus(a);
            if(!isCancelled){
                lyistlaAddButton(actions,'Reprogramar',async()=>lyistlaOpenReschedule(a));
                if(a.status!=='confirmada')lyistlaAddButton(actions,'Confirmar',async()=>{
                    if(!confirm('¿Confirmar esta cita y preparar mensaje de WhatsApp?'))return;
                    const {error}=await supabaseClient.from('lystla_appointments').update({status:'confirmada'}).eq('id',a.id);
                    if(error){alert('No se pudo confirmar: '+error.message);return;}
                    const message=`Hola ${a.client_name}, tu cita en Lyistla by Fary Montes está CONFIRMADA para el ${lyistlaAppointmentText(a)}. Servicio: ${lyistlaServiceName(a)}. ¡Nos vemos! Si necesitas cancelar o cambiar la cita, por favor avísanos con anticipación.`;
                    lyistlaClientWhatsApp(a,message);
                    await lyistlaLoadAppointments();
                });
                lyistlaAddButton(actions,'Proponer otro horario',async()=>{
                    const alternatives=lyistlaFreeAlternatives(a);
                    const suggestion=alternatives.length?` Tengo disponibles estos horarios para el mismo día: ${alternatives.join(', ')}.`:' Podemos revisar juntos otra fecha y horario disponible.';
                    const message=`Hola ${a.client_name}, gracias por solicitar tu cita en Lyistla. En el horario del ${lyistlaAppointmentText(a)} no me será posible atenderte.${suggestion} ¿Cuál te acomoda? Te confirmaré el nuevo horario por este medio.`;
                    lyistlaClientWhatsApp(a,message);
                    alert('La cita ORIGINAL sigue apartada. Cuando el cliente acepte otro horario, registra el cambio; si ya no habrá cita, usa «Cancelar y liberar».');
                });
                const more=document.createElement('details');more.style.cssText='width:100%;margin-top:5px';
                const summary=document.createElement('summary');summary.textContent='Más opciones';summary.style.cssText='font-size:12px;cursor:pointer';more.appendChild(summary);
                lyistlaAddButton(more,'Cancelar y liberar',async()=>{
                    if(!confirm('¿Cancelar definitivamente esta cita y liberar el horario?'))return;
                    const {error}=await supabaseClient.from('lystla_appointments').update({status:'cancelada'}).eq('id',a.id);
                    if(error){alert('No se pudo cancelar: '+error.message);return;}
                    await lyistlaLoadAppointments();
                });
                actions.appendChild(more);
                if(a.status==='confirmada'){
                    lyistlaAddButton(actions,'Recordatorio WhatsApp',async()=>{
                        const tomorrow=lyistlaDayShift(lyistlaLocalToday(),1)===a.appointment_date;
                        const message=`Hola ${a.client_name}, te recordamos tu cita ${tomorrow?'de mañana':'programada'} en Lyistla by Fary Montes: ${lyistlaAppointmentText(a)}, para ${lyistlaServiceName(a)}. Si no podrás asistir, por favor avísanos con anticipación. ¡Te esperamos!`;
                        lyistlaClientWhatsApp(a,message);
                    });
                }
            }else{const note=document.createElement('small');note.textContent='Horario liberado';actions.appendChild(note);}
            card.appendChild(actions);
            return card;
        }
        let lyistlaAppointmentToReschedule = null;

        function lyistlaOpenReschedule(appointment) {
            lyistlaAppointmentToReschedule = appointment;
            $('reschedule-client').textContent =
                `${appointment.client_name} · ${lyistlaServiceName(appointment)}`;
            $('reschedule-date').value = appointment.appointment_date;
            $('reschedule-time').value = String(appointment.appointment_time).slice(0, 5);
            $('reschedule-modal').hidden = false;
        }

        function lyistlaCloseReschedule() {
            $('reschedule-modal').hidden = true;
            lyistlaAppointmentToReschedule = null;
        }

        async function lyistlaSaveReschedule() {
            const appointment = lyistlaAppointmentToReschedule;
            if (!appointment) return;
            const date = $('reschedule-date').value;
            const time = $('reschedule-time').value;
            if (!date || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || Number(time.slice(3, 5)) % 30 !== 0) {
                alert('Revisa la fecha y elige una hora en intervalos de 30 minutos.');
                return;
            }
            if (date < lyistlaLocalToday()) {
                alert('No puedes reprogramar una reservación a una fecha pasada.');
                return;
            }
            const duration = Number(
                appointment.duration_minutes ||
                data.services.find((service) => String(service.id) === String(appointment.service_id))?.duration ||
                30
            );
            const start = lyistlaMinutes(time);
            const end = start + duration;
            try {
                const [{ data: sameDay, error: appointmentsError }, { data: blocks, error: blocksError }] = await Promise.all([
                    supabaseClient.from('lystla_appointments')
                        .select('id,appointment_time,duration_minutes,status')
                        .eq('appointment_date', date),
                    supabaseClient.from('lyistla_blocks')
                        .select('id,start_time,end_time')
                        .eq('block_date', date)
                ]);
                if (appointmentsError) throw appointmentsError;
                if (blocksError) throw blocksError;
                const conflict = (sameDay || []).some((other) => {
                    if (String(other.id) === String(appointment.id) || !lyistlaActiveStatus(other)) return false;
                    const otherStart = lyistlaMinutes(other.appointment_time);
                    const otherEnd = otherStart + Number(other.duration_minutes || 30);
                    return start < otherEnd && end > otherStart;
                });
                const blocked = (blocks || []).some((block) =>
                    start < lyistlaMinutes(block.end_time) &&
                    end > lyistlaMinutes(block.start_time)
                );
                if (conflict || blocked) {
                    alert('Ese horario ya está ocupado o bloqueado. Elige otro.');
                    return;
                }
                if (start < lyistlaBusinessOpenMinutes() || end > lyistlaBusinessCloseMinutes() ||
                    new Date(`${date}T12:00:00Z`).getUTCDay() === 0) {
                    if (!confirm('Este horario está fuera del horario habitual. ¿Deseas guardarlo como horario especial?')) return;
                }
                const { data: updated, error } = await supabaseClient
                    .from('lystla_appointments')
                    .update({ appointment_date: date, appointment_time: time })
                    .eq('id', appointment.id)
                    .select('id')
                    .maybeSingle();
                if (error) throw error;
                if (!updated) throw new Error('No se pudo actualizar la reservación. Revisa los permisos.');
                const updatedAppointment = { ...appointment, appointment_date: date, appointment_time: time };
                const message =
                    `Hola ${appointment.client_name}, tu reservación en Lyistla se cambió para el ${lyistlaAppointmentText(updatedAppointment)}. Servicio: ${lyistlaServiceName(appointment)}. ¡Te esperamos!`;
                lyistlaCloseReschedule();
                await lyistlaLoadAppointments();
                showToast('Reservación reprogramada.');
                lyistlaClientWhatsApp(updatedAppointment, message);
            } catch (error) {
                console.error('No se pudo reprogramar la reservación:', error);
                alert('No se pudo reprogramar: ' + (error.message || error));
            }
        }

        $('reschedule-save').addEventListener('click', lyistlaSaveReschedule);
        $('reschedule-cancel').addEventListener('click', lyistlaCloseReschedule);
        $('reschedule-close').addEventListener('click', lyistlaCloseReschedule);
        $('reschedule-modal').addEventListener('click', (event) => {
            if (event.target.id === 'reschedule-modal') lyistlaCloseReschedule();
        });

        async function lyistlaLoadDay(){
            const date=lyistlaDayInput.value;
            if(!date)return;

            const requestId=++lyistlaDayRequest;
            const target=document.getElementById('lyistla-live-agenda');
            const slots=document.getElementById('lyistla-calendar-slots');
            document.getElementById('lyistla-day-title').textContent=lyistlaReadableDate(date);
            target.textContent='Consultando citas...';
            slots.textContent='Cargando horarios...';

            try {
                const [
                    {data:blocks,error:blocksError},
                    {data:appointments,error:appointmentsError}
                ]=await Promise.all([
                    supabaseClient.from('lyistla_blocks')
                        .select('id,block_date,start_time,end_time,reason')
                        .eq('block_date',date)
                        .order('start_time'),
                    supabaseClient.from('lystla_appointments')
                        .select('id,client_name,client_phone,appointment_date,appointment_time,duration_minutes,status,notes,service_id,staff_id,chair_id')
                        .eq('appointment_date',date)
                        .order('appointment_time')
                ]);

                if(requestId!==lyistlaDayRequest)return;
                if(blocksError)throw blocksError;
                if(appointmentsError)throw appointmentsError;

                lyistlaBlocks=blocks||[];
                lyistlaDayAppointments=appointments||[];
                const current=lyistlaDayAppointments;
                target.replaceChildren();

                const header=document.createElement('div');
                header.style.cssText='font-weight:600;margin:10px 0';
                header.textContent='Citas del día: '+current.length+' · Pendientes: '+current.filter(a=>a.status==='pendiente').length;
                target.appendChild(header);

                if(!current.length){
                    const empty=document.createElement('p');
                    empty.textContent='Sin citas para este día. Selecciona otra fecha o pulsa «Ir a próxima pendiente».';
                    target.appendChild(empty);
                }
                current.forEach(a=>target.appendChild(lyistlaRenderAppointment(a)));

                const active=lyistlaDayAppointments.filter(lyistlaActiveStatus);
                slots.replaceChildren();
                const sunday=new Date(date+'T12:00:00Z').getUTCDay()===0;
                const appointmentStarts=active.map(a=>lyistlaMinutes(a.appointment_time));
                const appointmentEnds=active.map(a=>lyistlaMinutes(a.appointment_time)+Number(a.duration_minutes||30));
                const opening = lyistlaBusinessOpenMinutes();
                const closing = lyistlaBusinessCloseMinutes();
                const specialStart=appointmentStarts.some(value=>value<opening);
                const specialEnd=appointmentEnds.some(value=>value>closing);
                const startMinute=sunday?Math.max(0,Math.min(opening,...appointmentStarts)):(specialStart?Math.max(0,Math.min(...appointmentStarts)):opening);
                const endMinute=sunday?Math.min(1440,Math.max(closing,...appointmentEnds)):(specialEnd?Math.min(1440,Math.max(...appointmentEnds)):closing);

                for(let minute=startMinute;minute<endMinute;minute+=30){
                    const slotEnd=minute+30;
                    const appt=active.find(a=>minute<lyistlaMinutes(a.appointment_time)+Number(a.duration_minutes||30)&&slotEnd>lyistlaMinutes(a.appointment_time));
                    const block=lyistlaBlocks.find(b=>minute<lyistlaMinutes(b.end_time)&&slotEnd>lyistlaMinutes(b.start_time));
                    const time=lyistlaClock(minute);
                    const special=sunday||minute<opening||minute>=closing;
                    const btn=document.createElement('button');
                    btn.type='button';
                    btn.className='btn light';
                    btn.style.cssText='padding:9px 5px;font-size:12px;min-height:51px;white-space:normal;line-height:1.4;border:1px solid #ddd';
                    btn.textContent=lyistlaTimeLabel(time)+' · '+(appt?'Cita: '+appt.client_name:block?'Bloqueado':special?'Especial · previa cita':'Libre');

                    if(appt){
                        btn.style.borderColor='#ad7d88';
                        btn.onclick=()=>document.getElementById('lyistla-cita-'+appt.id)?.scrollIntoView({behavior:'smooth',block:'center'});
                    }else if(block){
                        btn.onclick=async()=>{
                            if(!confirm('¿Liberar el bloqueo del '+lyistlaReadableDate(date)+'?'))return;
                            const {error}=await supabaseClient.from('lyistla_blocks').delete().eq('id',block.id);
                            if(error)alert(error.message);else await lyistlaLoadDay();
                        };
                    }else if(!special){
                        btn.onclick=async()=>{
                            if(!confirm('¿Bloquear '+lyistlaReadableDate(date)+' a las '+lyistlaTimeLabel(time)+' durante 30 minutos?'))return;
                            const {error}=await supabaseClient.from('lyistla_blocks').insert({block_date:date,start_time:time,end_time:lyistlaClock(slotEnd),reason:'Ausencia administrativa'});
                            if(error)alert(error.message);else await lyistlaLoadDay();
                        };
                    }else{
                        btn.disabled=true;
                        btn.title='Solo previa cita; no se habilita automáticamente';
                    }
                    slots.appendChild(btn);
                }
            }catch(error){
                if(requestId!==lyistlaDayRequest)return;
                target.textContent='Error al consultar reservaciones: '+(error.message||error);
                slots.textContent='No se pudieron cargar los horarios.';
            }
        }

        document.getElementById('lyistla-refresh')?.addEventListener('click',lyistlaLoadAppointments);
        lyistlaDayInput?.addEventListener('change',lyistlaLoadDay);
        document.getElementById('lyistla-prev-day')?.addEventListener('click',()=>{lyistlaDayInput.value=lyistlaDayShift(lyistlaDayInput.value,-1);lyistlaLoadDay();});
        document.getElementById('lyistla-next-day')?.addEventListener('click',()=>{lyistlaDayInput.value=lyistlaDayShift(lyistlaDayInput.value,1);lyistlaLoadDay();});
        document.getElementById('lyistla-next-pending')?.addEventListener('click',()=>{
            const next=lyistlaAppointments.find(a=>a.status==='pendiente'&&a.appointment_date>=lyistlaLocalToday());
            if(!next){alert('No hay citas pendientes próximas en la consulta actual.');return;}
            lyistlaDayInput.value=next.appointment_date;lyistlaLoadDay();
        });
        document.getElementById('lyistla-block-day')?.addEventListener('click',async()=>{
            const date=lyistlaDayInput.value;
            const openTime=data.settings.open||'09:00';
            const closeTime=data.settings.close||'19:00';
            if(!date||!confirm(`¿Bloquear ${lyistlaReadableDate(date)} de ${openTime} a ${closeTime}? Las citas ya existentes no se cancelan automáticamente.`))return;
            const {error}=await supabaseClient.from('lyistla_blocks').insert({block_date:date,start_time:openTime,end_time:closeTime,reason:'Día bloqueado'});
            if(error)alert(error.message);else await lyistlaLoadDay();
        });

        renderAll();
        checkAdminSession();

    