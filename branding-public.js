'use strict';

(async function () {
    const url = "https://nwbkczxzgjsdwdnnizao.supabase.co";
    const key = "sb_publishable_kIATMLB1KuEd9wpMT2eFDA_Z5w0uWen";
    try {
        const response = await fetch(url + "/rest/v1/rpc/lyistla_public_branding", {
            method:"POST",
            headers:{"apikey":key,"Content-Type":"application/json"},
            body:"{}"
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        const safeUrl = function (value) {
            try {
                const parsed = new URL(value);
                return parsed.protocol === "https:" && parsed.hostname === "nwbkczxzgjsdwdnnizao.supabase.co" ? parsed.href : "";
            } catch (error) { return ""; }
        };
        const cover = safeUrl(data && data.cover_url);
        const logo = safeUrl(data && data.logo_url);
        const hero = document.querySelector(".hero");
        if (cover && hero) hero.style.backgroundImage = 'url("' + cover + '")';
        if (logo) {
            const caption = document.querySelector(".hero-caption");
            if (caption && !caption.querySelector(".lyistla-brand-logo")) {
                const image = document.createElement("img");
                image.className = "lyistla-brand-logo";
                image.src = logo;
                image.alt = "Logotipo Lyistla by Fary Montes";
                image.style.cssText = "display:block;max-width:150px;max-height:76px;object-fit:contain;margin:0 auto 8px;";
                caption.prepend(image);
            }
        }
    } catch (error) { console.warn("No se pudo cargar la identidad visual de Lyistla:",error); }
})();
