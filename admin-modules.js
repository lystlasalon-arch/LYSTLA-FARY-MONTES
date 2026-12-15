'use strict';

(function () {
    const el = function (id) { return document.getElementById(id); };
    const esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
    const money = function (v) { return new Intl.NumberFormat("es-MX", {style:"currency",currency:"MXN"}).format(Number(v) || 0); };
    const toast = function (m) { if (typeof showToast === "function") showToast(m); else alert(m); };
    let staff = [];
    let chairs = [];
    let cash = null;
    let movements = [];
    let loaded = false;
    let loading = false;

    function fail(label, error) {
        console.error(label, error);
        toast(label + ": " + (error && error.message ? error.message : "Error de conexión."));
    }

    async function userId() {
        const r = await supabaseClient.auth.getUser();
        if (r.error) throw r.error;
        if (!r.data.user) throw new Error("La sesión administrativa terminó.");
        return r.data.user.id;
    }

    async function loadStaff() {
        const r = await supabaseClient.from("lystla_staff").select("*").order("sort_order").order("full_name");
        if (r.error) throw r.error;
        staff = r.data || [];
        renderStaff();
        fillStaffOptions();
    }

    function renderStaff() {
        const target = el("staff-list");
        if (!target) return;
        if (!staff.length) {
            target.innerHTML = '<div class="empty">Todavía no hay integrantes registrados.</div>';
            return;
        }
        target.innerHTML = staff.map(function (p) {
            return '<article class="module-row"><div class="module-row-main"><div class="module-row-title">' + esc(p.full_name) + '</div><div class="module-row-meta">' + esc(p.role) + ' · ' + (p.active ? "Activo" : "Inactivo") + '</div><div class="module-row-meta">' + esc(p.phone || "Sin teléfono") + ' · ' + esc(p.email || "Sin correo") + '</div>' + (p.notes ? '<div class="module-row-meta">' + esc(p.notes) + '</div>' : '') + '</div><div class="module-row-actions"><button class="btn light" type="button" data-staff-edit="' + p.id + '">Editar</button><button class="btn ' + (p.active ? "danger" : "light") + '" type="button" data-staff-toggle="' + p.id + '" data-active="' + p.active + '">' + (p.active ? "Desactivar" : "Activar") + '</button></div></article>';
        }).join("");
    }

    function resetStaff() {
        el("staff-form").reset();
        el("staff-id").value = "";
        el("staff-save").textContent = "Guardar integrante";
        el("staff-cancel").hidden = true;
    }

    function editStaff(id) {
        const p = staff.find(function (x) { return x.id === id; });
        if (!p) return;
        el("staff-id").value = p.id;
        el("staff-name").value = p.full_name || "";
        el("staff-role").value = p.role || "";
        el("staff-phone").value = p.phone || "";
        el("staff-email").value = p.email || "";
        el("staff-notes").value = p.notes || "";
        el("staff-save").textContent = "Guardar cambios";
        el("staff-cancel").hidden = false;
        el("staff-form").scrollIntoView({behavior:"smooth",block:"start"});
    }

    async function saveStaff(event) {
        event.preventDefault();
        const id = el("staff-id").value;
        const payload = {
            full_name: el("staff-name").value.trim(),
            role: el("staff-role").value.trim(),
            phone: el("staff-phone").value.trim(),
            email: el("staff-email").value.trim(),
            notes: el("staff-notes").value.trim(),
            updated_at: new Date().toISOString()
        };
        if (payload.full_name.length < 2 || payload.role.length < 2) {
            toast("Revisa el nombre y la especialidad.");
            return;
        }
        try {
            const q = id ? supabaseClient.from("lystla_staff").update(payload).eq("id", id) : supabaseClient.from("lystla_staff").insert(payload);
            const r = await q;
            if (r.error) throw r.error;
            resetStaff();
            await loadStaff();
            await loadChairs();
            toast("Personal guardado.");
        } catch (error) { fail("No se pudo guardar el personal", error); }
    }

    async function toggleStaff(id, active) {
        try {
            const r = await supabaseClient.from("lystla_staff").update({active:!active,updated_at:new Date().toISOString()}).eq("id",id);
            if (r.error) throw r.error;
            await loadStaff();
            await loadChairs();
            toast(active ? "Integrante desactivado." : "Integrante activado.");
        } catch (error) { fail("No se pudo cambiar el estado", error); }
    }

    function fillStaffOptions() {
        const select = el("chair-staff");
        if (!select) return;
        const current = select.value;
        select.innerHTML = '<option value="">Sin asignar</option>' + staff.filter(function (p) { return p.active; }).map(function (p) {
            return '<option value="' + p.id + '">' + esc(p.full_name) + ' · ' + esc(p.role) + '</option>';
        }).join("");
        select.value = current;
    }

    async function loadChairs() {
        const r = await supabaseClient.from("lystla_chairs").select("*,lystla_staff(full_name)").order("sort_order").order("name");
        if (r.error) throw r.error;
        chairs = r.data || [];
        renderChairs();
        fillStaffOptions();
        refreshAssignments();
    }

    function renderChairs() {
        const target = el("chairs-list");
        if (!target) return;
        if (!chairs.length) {
            target.innerHTML = '<div class="empty">No hay sillones registrados. Agrega el primero arriba.</div>';
            return;
        }
        const status = {disponible:"Disponible",mantenimiento:"En mantenimiento",inactivo:"Inactivo"};
        target.innerHTML = chairs.map(function (c) {
            return '<article class="module-row"><div class="module-row-main"><div class="module-row-title">' + esc(c.name) + '</div><div class="module-row-meta">' + esc(c.location || "Sin área") + ' · ' + esc(status[c.status] || c.status) + '</div><div class="module-row-meta">Responsable: ' + esc(c.lystla_staff && c.lystla_staff.full_name || "Sin asignar") + '</div>' + (c.notes ? '<div class="module-row-meta">' + esc(c.notes) + '</div>' : '') + '</div><div class="module-row-actions"><button class="btn light" type="button" data-chair-edit="' + c.id + '">Editar</button></div></article>';
        }).join("");
    }

    function resetChair() {
        el("chair-form").reset();
        el("chair-id").value = "";
        el("chair-status").value = "disponible";
        el("chair-save").textContent = "Guardar sillón";
        el("chair-cancel").hidden = true;
    }

    function editChair(id) {
        const c = chairs.find(function (x) { return x.id === id; });
        if (!c) return;
        el("chair-id").value = c.id;
        el("chair-name").value = c.name || "";
        el("chair-location").value = c.location || "";
        el("chair-staff").value = c.staff_id || "";
        el("chair-status").value = c.status || "disponible";
        el("chair-notes").value = c.notes || "";
        el("chair-save").textContent = "Guardar cambios";
        el("chair-cancel").hidden = false;
        el("chair-form").scrollIntoView({behavior:"smooth",block:"start"});
    }

    async function saveChair(event) {
        event.preventDefault();
        const id = el("chair-id").value;
        const payload = {
            name: el("chair-name").value.trim(),
            location: el("chair-location").value.trim(),
            staff_id: el("chair-staff").value || null,
            status: el("chair-status").value,
            notes: el("chair-notes").value.trim(),
            updated_at: new Date().toISOString()
        };
        try {
            const q = id ? supabaseClient.from("lystla_chairs").update(payload).eq("id",id) : supabaseClient.from("lystla_chairs").insert(payload);
            const r = await q;
            if (r.error) throw r.error;
            resetChair();
            await loadChairs();
            toast("Sillón guardado.");
        } catch (error) { fail("No se pudo guardar el sillón", error); }
    }

    function refreshAssignments() {
        const root = el("lyistla-live-agenda");
        if (!root || !Array.isArray(lyistlaDayAppointments)) return;
        root.querySelectorAll('[id^="lyistla-cita-"]').forEach(function (card) {
            if (card.querySelector(".assignment-controls")) return;
            const id = card.id.replace("lyistla-cita-","");
            const appt = lyistlaDayAppointments.find(function (a) { return String(a.id) === String(id); });
            if (!appt) return;
            const activeStaff = staff.filter(function (p) { return p.active; });
            const activeChairs = chairs.filter(function (c) { return c.status === "disponible"; });
            const row = document.createElement("div");
            row.className = "assignment-controls";
            row.innerHTML = '<label>Personal asignado<select data-assign-staff><option value="">Sin asignar</option>' + activeStaff.map(function (p) { return '<option value="' + p.id + '">' + esc(p.full_name) + '</option>'; }).join("") + '</select></label><label>Sillón o estación<select data-assign-chair><option value="">Sin asignar</option>' + activeChairs.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join("") + '</select></label><button type="button" class="btn light" data-assign-save>Guardar asignación</button>';
            row.querySelector("[data-assign-staff]").value = appt.staff_id || "";
            row.querySelector("[data-assign-chair]").value = appt.chair_id || "";
            row.querySelector("[data-assign-save]").addEventListener("click", function () { saveAssignment(appt,row); });
            card.appendChild(row);
        });
    }

    async function saveAssignment(appt, row) {
        const staffId = row.querySelector("[data-assign-staff]").value || null;
        const chairId = row.querySelector("[data-assign-chair]").value || null;
        const start = lyistlaMinutes(appt.appointment_time);
        const end = start + Number(appt.duration_minutes || 30);
        const conflict = lyistlaDayAppointments.some(function (other) {
            if (String(other.id) === String(appt.id) || !lyistlaActiveStatus(other)) return false;
            const otherStart = lyistlaMinutes(other.appointment_time);
            const otherEnd = otherStart + Number(other.duration_minutes || 30);
            const overlap = start < otherEnd && end > otherStart;
            return overlap && ((staffId && String(other.staff_id || "") === staffId) || (chairId && String(other.chair_id || "") === chairId));
        });
        if (conflict) {
            toast("Ese sillón o integrante ya está asignado a otra cita en ese horario.");
            return;
        }
        try {
            const r = await supabaseClient.from("lystla_appointments").update({staff_id:staffId,chair_id:chairId}).eq("id",appt.id).select("id").maybeSingle();
            if (r.error) throw r.error;
            if (!r.data) throw new Error("No se guardó la asignación. Revisa la sesión administrativa.");
            await lyistlaLoadAppointments();
            toast("Asignación guardada.");
        } catch (error) { fail("No se pudo asignar la cita",error); }
    }

    async function loadCash() {
        const r = await supabaseClient.from("lystla_cash_sessions").select("*").eq("status","abierta").maybeSingle();
        if (r.error) throw r.error;
        cash = r.data || null;
        if (cash) {
            const m = await supabaseClient.from("lystla_cash_movements").select("*").eq("session_id",cash.id).order("created_at",{ascending:false});
            if (m.error) throw m.error;
            movements = m.data || [];
        } else { movements = []; }
        renderCash();
        await loadCashHistory();
    }

    function totals() {
        const sum = function (type, method) {
            return movements.filter(function (m) { return m.movement_type === type && (!method || m.payment_method === method); }).reduce(function (n,m) { return n + Number(m.amount); },0);
        };
        return {
            income:sum("ingreso"),
            expense:sum("egreso"),
            expected:Number(cash && cash.opening_cash || 0)+sum("ingreso","efectivo")-sum("egreso","efectivo")
        };
    }

    function renderCash() {
        const status = el("cash-status");
        if (!status) return;
        if (!cash) {
            status.innerHTML = '<div class="empty">No hay una caja abierta.</div>';
            el("cash-open-wrap").hidden = false;
            el("cash-active-wrap").hidden = true;
            return;
        }
        const t = totals();
        status.innerHTML = '<article class="module-row"><div class="module-row-main"><div class="module-row-title">Caja abierta</div><div class="module-row-meta">Apertura: ' + esc(new Date(cash.opened_at).toLocaleString("es-MX")) + '</div><div class="module-row-meta">Fondo inicial: ' + money(cash.opening_cash) + '</div></div><span class="status confirmada">En operación</span></article>';
        el("cash-open-wrap").hidden = true;
        el("cash-active-wrap").hidden = false;
        el("cash-summary").innerHTML = '<div><span>Ingresos</span><strong>' + money(t.income) + '</strong></div><div><span>Egresos</span><strong>' + money(t.expense) + '</strong></div><div><span>Efectivo esperado</span><strong>' + money(t.expected) + '</strong></div>';
        el("cash-movements").innerHTML = movements.length ? movements.map(function (m) {
            return '<article class="module-row"><div class="module-row-main"><div class="module-row-title">' + esc(m.description) + '</div><div class="module-row-meta">' + esc(m.category) + ' · ' + esc(m.payment_method) + ' · ' + esc(new Date(m.created_at).toLocaleString("es-MX")) + '</div></div><strong>' + (m.movement_type === "egreso" ? "−" : "+") + money(m.amount) + '</strong></article>';
        }).join("") : '<div class="empty">Todavía no hay movimientos.</div>';
    }

    async function loadCashHistory() {
        const target = el("cash-history");
        const r = await supabaseClient.from("lystla_cash_sessions").select("*").eq("status","cerrada").order("closed_at",{ascending:false}).limit(10);
        if (r.error) throw r.error;
        target.innerHTML = (r.data || []).length ? r.data.map(function (s) {
            return '<article class="module-row"><div class="module-row-main"><div class="module-row-title">Corte · ' + esc(new Date(s.closed_at).toLocaleString("es-MX")) + '</div><div class="module-row-meta">Fondo inicial: ' + money(s.opening_cash) + ' · Efectivo contado: ' + money(s.closing_cash) + '</div><div class="module-row-meta">' + esc(s.notes || "Sin observaciones") + '</div></div><span class="status">Cerrada</span></article>';
        }).join("") : '<div class="empty">Todavía no hay cortes anteriores.</div>';
    }

    async function openCash(event) {
        event.preventDefault();
        const amount = Number(el("cash-opening").value);
        if (!Number.isFinite(amount) || amount < 0) { toast("El fondo inicial no es válido."); return; }
        try {
            const r = await supabaseClient.from("lystla_cash_sessions").insert({opened_by:await userId(),opening_cash:amount,notes:el("cash-open-notes").value.trim()});
            if (r.error) throw r.error;
            el("cash-open-form").reset();
            await loadCash();
            toast("Caja abierta.");
        } catch (error) { fail("No se pudo abrir la caja",error); }
    }

    async function saveMovement(event) {
        event.preventDefault();
        if (!cash) { toast("Primero abre la caja."); return; }
        const amount = Number(el("cash-amount").value);
        const description = el("cash-description").value.trim();
        if (!Number.isFinite(amount) || amount <= 0 || description.length < 2) { toast("Revisa concepto e importe."); return; }
        try {
            const r = await supabaseClient.from("lystla_cash_movements").insert({
                session_id:cash.id,
                movement_type:el("cash-type").value,
                category:el("cash-category").value,
                description:description,
                amount:amount,
                payment_method:el("cash-method").value,
                created_by:await userId()
            });
            if (r.error) throw r.error;
            el("cash-movement-form").reset();
            await loadCash();
            toast("Movimiento registrado.");
        } catch (error) { fail("No se pudo registrar el movimiento",error); }
    }

    async function closeCash(event) {
        event.preventDefault();
        if (!cash) return;
        const amount = Number(el("cash-closing").value);
        if (!Number.isFinite(amount) || amount < 0) { toast("El efectivo contado no es válido."); return; }
        const t = totals();
        const difference = amount - t.expected;
        const note = el("cash-close-notes").value.trim();
        const notes = (note ? note + " · " : "") + "Diferencia de efectivo: " + money(difference) + ".";
        if (!confirm("Efectivo esperado: " + money(t.expected) + ". Diferencia: " + money(difference) + ". ¿Cerrar la caja?")) return;
        try {
            const r = await supabaseClient.from("lystla_cash_sessions").update({
                status:"cerrada",
                closing_cash:amount,
                closed_at:new Date().toISOString(),
                closed_by:await userId(),
                notes:notes
            }).eq("id",cash.id).eq("status","abierta");
            if (r.error) throw r.error;
            el("cash-close-form").reset();
            await loadCash();
            toast("Caja cerrada y corte guardado.");
        } catch (error) { fail("No se pudo cerrar la caja",error); }
    }

    async function loadBranding() {
        const r = await supabaseClient.from("lystla_business_settings").select("logo_url,cover_url").eq("setting_key","main").maybeSingle();
        if (r.error) throw r.error;
        if (r.data && r.data.cover_url) { el("branding-cover-preview").src = r.data.cover_url; el("branding-cover-preview").hidden = false; }
        if (r.data && r.data.logo_url) { el("branding-logo-preview").src = r.data.logo_url; el("branding-logo-preview").hidden = false; }
    }

    function setupPreview(inputId,previewId) {
        const input = el(inputId);
        const preview = el(previewId);
        input.addEventListener("change",function () {
            const file = input.files && input.files[0];
            if (!file) return;
            if (["image/jpeg","image/png","image/webp"].indexOf(file.type) < 0 || file.size > 10*1024*1024) {
                toast("Usa JPG, PNG o WEBP de máximo 10 MB.");
                input.value = "";
                return;
            }
            if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
            const objectUrl = URL.createObjectURL(file);
            preview.dataset.objectUrl = objectUrl;
            preview.src = objectUrl;
            preview.hidden = false;
        });
    }

    async function uploadBranding(file,kind) {
        if (!file) return null;
        const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const path = kind + "/" + Date.now() + "-" + Math.random().toString(36).slice(2,8) + "." + ext;
        const r = await supabaseClient.storage.from("lystla-branding").upload(path,file,{upsert:false,contentType:file.type,cacheControl:"3600"});
        if (r.error) throw r.error;
        return supabaseClient.storage.from("lystla-branding").getPublicUrl(path).data.publicUrl;
    }

    async function saveBranding() {
        const button = el("branding-save");
        const status = el("branding-status");
        const logoFile = el("branding-logo").files && el("branding-logo").files[0];
        const coverFile = el("branding-cover").files && el("branding-cover").files[0];
        if (!logoFile && !coverFile) { toast("Selecciona una imagen de portada o un logotipo."); return; }
        button.disabled = true;
        status.textContent = "Subiendo imágenes…";
        try {
            const old = await supabaseClient.from("lystla_business_settings").select("logo_url,cover_url").eq("setting_key","main").maybeSingle();
            if (old.error) throw old.error;
            const logoUrl = logoFile ? await uploadBranding(logoFile,"logo") : old.data && old.data.logo_url || "";
            const coverUrl = coverFile ? await uploadBranding(coverFile,"cover") : old.data && old.data.cover_url || "";
            const saved = await supabaseClient.from("lystla_business_settings").update({
                logo_url:logoUrl,
                cover_url:coverUrl,
                updated_at:new Date().toISOString()
            }).eq("setting_key","main");
            if (saved.error) throw saved.error;
            if (logoUrl) { el("branding-logo-preview").src = logoUrl; el("branding-logo-preview").hidden = false; }
            if (coverUrl) { el("branding-cover-preview").src = coverUrl; el("branding-cover-preview").hidden = false; }
            el("branding-logo").value = "";
            el("branding-cover").value = "";
            status.textContent = "Imágenes guardadas. La tienda pública las mostrará al actualizar.";
            toast("Identidad visual guardada.");
        } catch (error) {
            status.textContent = "No se pudieron guardar las imágenes.";
            fail("Error al guardar la identidad visual",error);
        } finally { button.disabled = false; }
    }


    let inventoryProducts = [];
    let inventoryHistory = [];

    function renderInventory() {
        const list = el("inventory-products");
        const select = el("inventory-product");
        if (!list || !select) return;
        const current = select.value;
        select.innerHTML = '<option value="">Selecciona un producto</option>' + inventoryProducts.map(function (p) {
            return '<option value="' + p.id + '">' + esc(p.name) + ' · ' + p.stock + ' pzas.</option>';
        }).join("");
        select.value = current;
        const low = inventoryProducts.filter(function (p) { return p.active !== false && Number(p.stock) <= 3; }).length;
        const total = inventoryProducts.reduce(function (n,p) { return n + Number(p.stock || 0); },0);
        el("inventory-summary").innerHTML =
            '<div><span>Productos registrados</span><strong>' + inventoryProducts.length + '</strong></div>' +
            '<div><span>Unidades en existencia</span><strong>' + total + '</strong></div>' +
            '<div><span>Por agotarse (3 o menos)</span><strong>' + low + '</strong></div>';
        list.innerHTML = inventoryProducts.length ? inventoryProducts.map(function (p) {
            const alert = Number(p.stock) <= 3;
            return '<article class="module-row"><div class="module-row-main"><div class="module-row-title">' + esc(p.name) + '</div><div class="module-row-meta">' + esc(p.category || "General") + ' · ' + money(p.price) + '</div></div><div class="module-row-actions"><strong>' + Number(p.stock) + ' pzas.</strong>' + (alert ? '<span class="status pendiente">Stock bajo</span>' : '<span class="status confirmada">Disponible</span>') + '<button class="btn danger" type="button" data-inventory-delete="' + esc(p.id) + '">Dar de baja</button></div></article>';
        }).join("") : '<div class="empty">Todavía no hay productos activos. Primero registra productos en la sección Productos.</div>';
        el("inventory-history").innerHTML = inventoryHistory.length ? inventoryHistory.map(function (m) {
            const type = {entrada:"Entrada",salida:"Salida",ajuste:"Ajuste"}[m.movement_type] || m.movement_type;
            return '<article class="module-row"><div class="module-row-main"><div class="module-row-title">' + esc(m.lystla_products && m.lystla_products.name || "Producto") + ' · ' + type + '</div><div class="module-row-meta">' + esc(new Date(m.created_at).toLocaleString("es-MX")) + ' · ' + esc(m.notes || "Sin observaciones") + '</div></div><div class="module-row-actions"><strong>' + m.stock_before + ' → ' + m.stock_after + '</strong></div></article>';
        }).join("") : '<div class="empty">Todavía no hay movimientos registrados.</div>';
    }

    async function loadInventory() {
        const [productsResult, historyResult] = await Promise.all([
            supabaseClient.from("lystla_products").select("id,name,category,price,stock,active").eq("active",true).order("name"),
            supabaseClient.from("lystla_inventory_movements").select("id,product_id,movement_type,quantity,stock_before,stock_after,notes,created_at,lystla_products(name)").order("created_at",{ascending:false}).limit(100)
        ]);
        if (productsResult.error) throw productsResult.error;
        if (historyResult.error) throw historyResult.error;
        inventoryProducts = productsResult.data || [];
        inventoryHistory = historyResult.data || [];
        renderInventory();
    }

    async function saveInventoryMovement(event) {
        event.preventDefault();
        const productId = el("inventory-product").value;
        const type = el("inventory-type").value;
        const quantity = Number(el("inventory-quantity").value);
        const notes = el("inventory-notes").value.trim();
        if (!productId || !Number.isInteger(quantity) || quantity < 0 || (type !== "ajuste" && quantity === 0)) {
            toast("Selecciona un producto y una cantidad válida. El ajuste permite establecer cero existencias.");
            return;
        }
        const button = el("inventory-save");
        button.disabled = true;
        try {
            const result = await supabaseClient.rpc("lystla_register_inventory_movement", {
                p_product_id:productId,
                p_movement_type:type,
                p_quantity:quantity,
                p_notes:notes
            });
            if (result.error) throw result.error;
            el("inventory-form").reset();
            await loadInventory();
            toast("Movimiento de inventario registrado.");
        } catch (error) { fail("No se pudo registrar el movimiento",error); }
        finally { button.disabled = false; }
    }

    function bind() {
        el("inventory-form").addEventListener("submit",saveInventoryMovement);
        el("inventory-refresh").addEventListener("click",function () { loadInventory().catch(function (e) { fail("No se pudo actualizar el inventario",e); }); });
        el("staff-form").addEventListener("submit",saveStaff);
        el("chair-form").addEventListener("submit",saveChair);
        el("cash-open-form").addEventListener("submit",openCash);
        el("cash-movement-form").addEventListener("submit",saveMovement);
        el("cash-close-form").addEventListener("submit",closeCash);
        el("staff-cancel").addEventListener("click",resetStaff);
        el("chair-cancel").addEventListener("click",resetChair);
        el("cash-refresh").addEventListener("click",function () { loadCash().catch(function (e) { fail("No se pudo actualizar la caja",e); }); });
        el("branding-save").addEventListener("click",saveBranding);
        setupPreview("branding-logo","branding-logo-preview");
        setupPreview("branding-cover","branding-cover-preview");
        document.addEventListener("click",function (event) {
            const target = event.target;
            const edit = target.closest("[data-staff-edit]");
            const toggle = target.closest("[data-staff-toggle]");
            const chairEdit = target.closest("[data-chair-edit]");
            const inventoryDelete = target.closest("[data-inventory-delete]");
            const tab = target.closest("[data-tab]");
            if (edit) editStaff(edit.dataset.staffEdit);
            if (toggle) toggleStaff(toggle.dataset.staffToggle,toggle.dataset.active === "true");
            if (chairEdit) editChair(chairEdit.dataset.chairEdit);
            if (inventoryDelete) {
                const productId = inventoryDelete.dataset.inventoryDelete;
                const product = inventoryProducts.find(function (p) { return p.id === productId; });
                if (product && confirm("¿Dar de baja " + product.name + "? Se conservará todo su historial de inventario.")) {
                    inventoryDelete.disabled = true;
                    supabaseClient.from("lystla_products")
                        .update({active:false,updated_at:new Date().toISOString()})
                        .eq("id",productId).eq("active",true).select("id")
                        .then(function (result) {
                            if (result.error) throw result.error;
                            if (!result.data || !result.data.length) throw new Error("No se pudo dar de baja el producto.");
                            return loadInventory();
                        })
                        .then(function () { toast("Producto dado de baja. Historial conservado."); })
                        .catch(function (error) { fail("No se pudo dar de baja el producto",error); inventoryDelete.disabled = false; });
                }
            }
            if (tab) {
                const t = tab.dataset.tab;
                if (t === "inventario") loadInventory().catch(function (e) { fail("No se pudo cargar inventario",e); });
                if (t === "sillones") loadChairs().catch(function (e) { fail("No se pudieron cargar sillones",e); });
                if (t === "personal") loadStaff().catch(function (e) { fail("No se pudo cargar personal",e); });
                if (t === "caja") loadCash().catch(function (e) { fail("No se pudo cargar caja",e); });
                if (t === "configuracion") loadBranding().catch(function (e) { fail("No se pudieron cargar imágenes",e); });
            }
        });
    }

    async function loadAll() {
        if (loading || loaded) return;
        loading = true;
        try {
            await loadStaff();
            await loadChairs();
            await loadCash();
            await loadBranding();
            loaded = true;
            refreshAssignments();
        } catch (error) { fail("No se pudieron iniciar todos los módulos",error); }
        finally { loading = false; }
    }

    function start() {
        const shell = el("admin-shell");
        if (!shell) return;
        bind();
        const agenda = el("lyistla-live-agenda");
        if (agenda) new MutationObserver(refreshAssignments).observe(agenda,{childList:true,subtree:true});
        const observer = new MutationObserver(function () {
            if (!shell.hidden) loadAll();
        });
        observer.observe(shell,{attributes:true,attributeFilter:["hidden"]});
        if (!shell.hidden) loadAll();
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",start,{once:true});
    else start();
})();
