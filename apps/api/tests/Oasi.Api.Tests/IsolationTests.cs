using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Oasi.Api.Tests;

/// <summary>Isolamento multi-tenant e white-label (punto 21 della richiesta).</summary>
[Collection("api")]
public sealed class IsolationTests(ApiFixture api)
{
    /// <summary>L'app mobile non ha un dominio: si presenta con l'identificativo dell'app (X-Oasi-App) e il token di Supabase</summary>
    private HttpClient MobileApp(string appId, Guid? userId = null)
    {
        var client = api.CreateClient();
        client.DefaultRequestHeaders.Add("X-Oasi-App", appId);
        if (userId is { } id) client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", ApiFixture.Token(id));
        return client;
    }

    [Fact]
    public async Task App_mobile_riconosciuta_dall_identificativo_dell_app_senza_dominio()
    {
        var config = await MobileApp("it.oasimetropolitana.app").GetFromJsonAsync<JsonElement>("/v1/public/tenant-config");
        Assert.Equal("Oasi Metropolitana", config.GetProperty("branding").GetProperty("appName").GetString());
        // Con il token dell'atleta: stesso profilo e stesse lezioni della Web App
        var giulia = MobileApp("it.oasimetropolitana.app", Seed.Giulia);
        var me = await giulia.GetFromJsonAsync<JsonElement>("/v1/me");
        Assert.Equal(ApiFixture.Id("oasi:member:stu-giulia"), me.GetProperty("current").GetProperty("memberId").GetGuid());
        var today = DateTime.Now.ToString("yyyy-MM-dd");
        var lessons = await giulia.GetFromJsonAsync<JsonElement[]>($"/v1/lessons?from={today}&to={DateTime.Now.AddDays(14):yyyy-MM-dd}");
        Assert.NotEmpty(lessons!);
        Assert.All(lessons!, l => Assert.Equal("auto", l.GetProperty("planAccess").GetString()));
        // Un'app sconosciuta non individua nessuna palestra; l'utente di Oasi non entra in un'altra palestra
        Assert.NotEqual(HttpStatusCode.OK, (await MobileApp("com.esempio.sconosciuta").GetAsync("/v1/public/tenant-config")).StatusCode);
        Assert.NotEqual(HttpStatusCode.OK, (await MobileApp("com.esempio.sconosciuta", Seed.Giulia).GetAsync($"/v1/lessons?from={today}&to={today}")).StatusCode);
    }

    /// <summary>App NekoAir: un'unica app per tutte le palestre, la palestra scelta arriva in X-Oasi-Tenant</summary>
    private HttpClient PickerApp(string? tenantSlug, Guid? userId = null)
    {
        var client = MobileApp("it.nekoair.app", userId);
        if (tenantSlug is not null) client.DefaultRequestHeaders.Add("X-Oasi-Tenant", tenantSlug);
        return client;
    }

    [Fact]
    public async Task App_NekoAir_fa_scegliere_solo_le_palestre_presenti_nell_app()
    {
        // Elenco delle palestre: Oasi ha scelto di comparire, Studio Prova no
        var list = await PickerApp(null).GetFromJsonAsync<JsonElement[]>("/v1/public/tenants?q=mod");
        var oasi = Assert.Single(list!);
        Assert.Equal("oasi-metropolitana", oasi.GetProperty("slug").GetString());
        Assert.Equal("Modena", oasi.GetProperty("city").GetString());
        Assert.Empty((await PickerApp(null).GetFromJsonAsync<JsonElement[]>("/v1/public/tenants?q=prova"))!);
        // L'elenco esiste solo nell'app con la scelta della palestra
        Assert.Equal(HttpStatusCode.NotFound, (await MobileApp("it.oasimetropolitana.app").GetAsync("/v1/public/tenants")).StatusCode);

        // Palestra scelta: marchio e dati di quella palestra
        var config = await PickerApp("oasi-metropolitana").GetFromJsonAsync<JsonElement>("/v1/public/tenant-config");
        Assert.Equal("Oasi Metropolitana", config.GetProperty("branding").GetProperty("appName").GetString());
        var me = await PickerApp("oasi-metropolitana", Seed.Giulia).GetFromJsonAsync<JsonElement>("/v1/me");
        Assert.Equal(ApiFixture.Id("oasi:member:stu-giulia"), me.GetProperty("current").GetProperty("memberId").GetGuid());
        // Una palestra non presente nell'app, o nessuna scelta: nessuna palestra
        Assert.NotEqual(HttpStatusCode.OK, (await PickerApp("studio-prova").GetAsync("/v1/public/tenant-config")).StatusCode);
        Assert.NotEqual(HttpStatusCode.OK, (await PickerApp(null).GetAsync("/v1/public/tenant-config")).StatusCode);
        // L'app con il marchio di Oasi non può essere dirottata su un'altra palestra
        var branded = MobileApp("it.oasimetropolitana.app");
        branded.DefaultRequestHeaders.Add("X-Oasi-Tenant", "studio-prova");
        Assert.Equal("Oasi Metropolitana", (await branded.GetFromJsonAsync<JsonElement>("/v1/public/tenant-config")).GetProperty("branding").GetProperty("appName").GetString());
        // L'utente di Oasi che sceglie un'altra palestra non vede i suoi dati
        await api.Sql("update platform.tenants set listed_in_app = true where slug = 'studio-prova'");
        try { Assert.NotEqual(HttpStatusCode.OK, (await PickerApp("studio-prova", Seed.Giulia).GetAsync("/v1/lessons")).StatusCode); }
        finally { await api.Sql("update platform.tenants set listed_in_app = false where slug = 'studio-prova'"); }
    }

    [Fact]
    public async Task Web_App_della_piattaforma_sceglie_la_palestra_dal_percorso()
    {
        HttpClient Platform(string? slug, Guid? user = null)
        {
            var c = api.For("piattaforma.example", user);
            if (slug is not null) c.DefaultRequestHeaders.Add("X-Oasi-Tenant", slug);
            return c;
        }
        // Palestre ospitate: qualunque palestra attiva, indicata nel percorso (/gyms/<slug>)
        Assert.Equal("Oasi Metropolitana", (await Platform("oasi-metropolitana").GetFromJsonAsync<JsonElement>("/v1/public/tenant-config")).GetProperty("branding").GetProperty("appName").GetString());
        Assert.Equal(HttpStatusCode.OK, (await Platform("studio-prova").GetAsync("/v1/public/tenant-config")).StatusCode);
        Assert.NotEqual(HttpStatusCode.OK, (await Platform("non-esiste").GetAsync("/v1/public/tenant-config")).StatusCode);
        // Elenco delle palestre per la pagina di scelta
        Assert.NotEmpty((await Platform(null).GetFromJsonAsync<JsonElement[]>("/v1/public/tenants"))!);
        // CORS ammesso per l'origine della piattaforma
        var req = new HttpRequestMessage(HttpMethod.Options, "/v1/me");
        req.Headers.Add("Origin", "https://piattaforma.example");
        req.Headers.Add("Access-Control-Request-Method", "GET");
        req.Headers.Add("Access-Control-Request-Headers", "authorization,x-oasi-tenant");
        Assert.Equal("https://piattaforma.example", (await api.CreateClient().SendAsync(req)).Headers.GetValues("Access-Control-Allow-Origin").Single());
        // L'utente vede i dati della sua palestra, non di un'altra
        var me = await Platform("oasi-metropolitana", Seed.Giulia).GetFromJsonAsync<JsonElement>("/v1/me");
        Assert.Equal(ApiFixture.Id("oasi:member:stu-giulia"), me.GetProperty("current").GetProperty("memberId").GetGuid());
        Assert.NotEqual(HttpStatusCode.OK, (await Platform("studio-prova", Seed.Giulia).GetAsync("/v1/lessons")).StatusCode);
        // Da un altro sito X-Oasi-Tenant non conta
        var other = api.For("sito-qualunque.example");
        other.DefaultRequestHeaders.Add("X-Oasi-Tenant", "oasi-metropolitana");
        Assert.NotEqual(HttpStatusCode.OK, (await other.GetAsync("/v1/public/tenant-config")).StatusCode);
    }

    [Fact]
    public async Task Atleta_vede_i_nomi_degli_insegnanti_e_l_insegnante_solo_i_piani_delle_sue_classi()
    {
        // L'atleta non legge l'elenco delle persone, ma vede chi insegna (solo nome e cognome)
        Assert.Equal(HttpStatusCode.Forbidden, (await api.For(Seed.OasiHost, Seed.Giulia).GetAsync("/v1/members")).StatusCode);
        var teachers = await api.For(Seed.OasiHost, Seed.Giulia).GetFromJsonAsync<JsonElement[]>("/v1/members/teachers");
        Assert.Equal(3, teachers!.Length);
        Assert.All(teachers, t => Assert.False(t.TryGetProperty("email", out _)));
        // Insegnante: i piani legati alle classi che insegna, non quelli delle altre classi
        var plans = await api.For(Seed.OasiHost, Seed.Chiara).GetFromJsonAsync<JsonElement[]>("/v1/member-plans?scope=teaching");
        var chiaraClasses = (await api.For(Seed.OasiHost, Seed.OasiAdmin).GetFromJsonAsync<JsonElement[]>("/v1/classes"))!
            .Where(c => c.GetProperty("teacherIds").EnumerateArray().Any(t => t.GetGuid() == ApiFixture.Id("oasi:member:tch-chiara")))
            .Select(c => c.GetProperty("id").GetGuid()).ToHashSet();
        Assert.NotEmpty(plans!);
        Assert.All(plans!, p => Assert.Contains(p.GetProperty("classId").GetGuid(), chiaraClasses));
        // Un'atleta non può usare la vista dell'insegnante
        var own = await api.For(Seed.OasiHost, Seed.Giulia).GetFromJsonAsync<JsonElement[]>("/v1/member-plans?scope=teaching");
        Assert.All(own!, p => Assert.Equal(Seed.GiuliaMember, p.GetProperty("memberId").GetGuid()));
    }

    [Fact]
    public async Task Manifest_della_palestra_chiesto_dal_server_della_Web_App_per_il_suo_dominio()
    {
        // Il server della Web App (Caddy) chiede il manifest indicando il dominio della richiesta
        var oasi = await api.CreateClient().GetFromJsonAsync<JsonElement>("/v1/public/manifest.webmanifest?host=oasimetropolitana.nekoair.com");
        Assert.Equal("Oasi Metropolitana", oasi.GetProperty("name").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await api.CreateClient().GetAsync("/v1/public/manifest.webmanifest?host=sconosciuto.nekoair.com")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await api.CreateClient().GetAsync("/v1/public/manifest.webmanifest")).StatusCode);
        // Il dominio della palestra è ammesso dal CORS
        var req = new HttpRequestMessage(HttpMethod.Options, "/v1/me");
        req.Headers.Add("Origin", "https://oasimetropolitana.nekoair.com");
        req.Headers.Add("Access-Control-Request-Method", "GET");
        Assert.Equal("https://oasimetropolitana.nekoair.com", (await api.CreateClient().SendAsync(req)).Headers.GetValues("Access-Control-Allow-Origin").Single());
        // e la palestra si riconosce dal dominio
        var cfg = await api.For("oasimetropolitana.nekoair.com").GetFromJsonAsync<JsonElement>("/v1/public/tenant-config");
        Assert.Equal("oasi-metropolitana", cfg.GetProperty("tenant").GetProperty("slug").GetString());
    }

    [Fact]
    public async Task Insegnante_vede_i_progressi_solo_degli_atleti_delle_sue_classi()
    {
        var ilaria = ApiFixture.Id("oasi:member:stu-ilaria");   // solo Tessuti Avanzato: non è un'atleta di Chiara
        // Chiara insegna Cerchio Intermedio, dove è iscritta Giulia
        Assert.Equal(HttpStatusCode.OK, (await api.For(Seed.OasiHost, Seed.Chiara).GetAsync($"/v1/progress?memberId={Seed.GiuliaMember}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await api.For(Seed.OasiHost, Seed.Chiara).GetAsync($"/v1/progress?memberId={ilaria}")).StatusCode);
        // L'amministrazione vede tutti; un'atleta non vede gli altri
        Assert.Equal(HttpStatusCode.OK, (await api.For(Seed.OasiHost, Seed.OasiAdmin).GetAsync($"/v1/progress?memberId={ilaria}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await api.For(Seed.OasiHost, Seed.Sofia).GetAsync($"/v1/progress?memberId={Seed.GiuliaMember}")).StatusCode);
        // Se la palestra nasconde i progressi agli insegnanti, Chiara non vede più nemmeno le sue atlete
        await api.Sql("update app.tenant_settings set settings = settings || '{\"progressVisibleToTeachers\": false}'::jsonb where tenant_id = (select id from platform.tenants where slug = 'oasi-metropolitana')");
        try { Assert.Equal(HttpStatusCode.Forbidden, (await api.For(Seed.OasiHost, Seed.Chiara).GetAsync($"/v1/progress?memberId={Seed.GiuliaMember}")).StatusCode); }
        finally { await api.Sql("update app.tenant_settings set settings = settings - 'progressVisibleToTeachers' where tenant_id = (select id from platform.tenants where slug = 'oasi-metropolitana')"); }
    }

    [Fact]
    public async Task Osservazioni_riservate_solo_a_chi_segue_l_atleta_anche_in_supplenza()
    {
        var ilaria = ApiFixture.Id("oasi:member:stu-ilaria");
        var classId = await api.Scalar<Guid>("select class_id from app.enrollments where member_id = @m and status = 'approved' limit 1", new { m = ilaria });
        var teacherUser = await api.Scalar<Guid>(@"select ms.user_id from app.class_teachers ct join app.memberships ms on ms.member_id = ct.member_id
            where ct.class_id = @c limit 1", new { c = classId });
        var note = await api.For(Seed.OasiHost, Seed.OasiAdmin).PostAsJsonAsync("/v1/feedback", new { memberId = ilaria, body = "Riservata: spalla", visibleToStudent = false });
        Assert.Equal(HttpStatusCode.Created, note.StatusCode);

        async Task<HttpStatusCode> Read(Guid user) => (await api.For(Seed.OasiHost, user).GetAsync($"/v1/feedback?memberId={ilaria}")).StatusCode;
        Assert.Equal(HttpStatusCode.OK, await Read(teacherUser));        // la sua insegnante
        Assert.Equal(HttpStatusCode.Forbidden, await Read(Seed.Chiara)); // un'insegnante che non la segue

        // Chiara sostituisce in una prossima lezione di Ilaria: vede note e progressi, e può scrivere un'osservazione
        var lesson = await api.Scalar<Guid>("select id from app.lessons where class_id = @c and date > current_date and status <> 'cancelled' order by date limit 1", new { c = classId });
        var chiaraMember = ApiFixture.Id("oasi:member:tch-chiara");
        await api.Sql("update app.lessons set substitute_member_id = @s where id = @l", new { s = chiaraMember, l = lesson });
        try
        {
            Assert.Equal(HttpStatusCode.OK, await Read(Seed.Chiara));
            Assert.Equal(HttpStatusCode.OK, (await api.For(Seed.OasiHost, Seed.Chiara).GetAsync($"/v1/progress?memberId={ilaria}")).StatusCode);
            Assert.Equal(HttpStatusCode.Created, (await api.For(Seed.OasiHost, Seed.Chiara).PostAsJsonAsync("/v1/feedback", new { memberId = ilaria, body = "Lezione in supplenza ok" })).StatusCode);
            // Passato il giorno dopo la lezione l'accesso si chiude da solo
            await api.Sql("update app.lessons set substitute_member_id = null where id = @l", new { l = lesson });
            var past = await api.Scalar<Guid>("select id from app.lessons where class_id = @c and date < current_date - 1 order by date desc limit 1", new { c = classId });
            await api.Sql("update app.lessons set substitute_member_id = @s where id = @l", new { s = chiaraMember, l = past });
            Assert.Equal(HttpStatusCode.Forbidden, await Read(Seed.Chiara));
            await api.Sql("update app.lessons set substitute_member_id = null where id = @l", new { l = past });
        }
        finally { await api.Sql("update app.lessons set substitute_member_id = null where substitute_member_id = @s", new { s = chiaraMember }); }

        // Scelta della palestra: osservazioni riservate visibili a tutti gli insegnanti
        var settings = await api.For(Seed.OasiHost, Seed.OasiAdmin).PutAsJsonAsync("/v1/settings", new { feedbackVisibleToAllTeachers = true });
        Assert.Equal(HttpStatusCode.OK, settings.StatusCode);
        try { Assert.Equal(HttpStatusCode.OK, await Read(Seed.Chiara)); }
        finally { await api.For(Seed.OasiHost, Seed.OasiAdmin).PutAsJsonAsync("/v1/settings", new { feedbackVisibleToAllTeachers = false }); }
        Assert.Equal(HttpStatusCode.BadRequest, (await api.For(Seed.OasiHost, Seed.OasiAdmin).PutAsJsonAsync("/v1/settings", new { feedbackVisibleToAllTeachers = "sì" })).StatusCode);
        // L'atleta non vede la nota riservata
        var ilariaUser = await api.Scalar<Guid>("select user_id from app.memberships where member_id = @m", new { m = ilaria });
        var own = await api.For(Seed.OasiHost, ilariaUser).GetFromJsonAsync<JsonElement[]>("/v1/feedback");
        Assert.DoesNotContain(own!, f => f.GetProperty("body").GetString() == "Riservata: spalla");
    }

    [Fact]
    public async Task Web_App_dentro_l_app_nativa_ammessa_dal_CORS_e_registrazione_del_telefono_per_le_push()
    {
        foreach (var origin in new[] { "capacitor://localhost", "https://localhost" })
        {
            var req = new HttpRequestMessage(HttpMethod.Options, "/v1/me");
            req.Headers.Add("Origin", origin);
            req.Headers.Add("Access-Control-Request-Method", "GET");
            req.Headers.Add("Access-Control-Request-Headers", "authorization,x-oasi-app");
            var res = await api.CreateClient().SendAsync(req);
            Assert.Equal(origin, res.Headers.GetValues("Access-Control-Allow-Origin").Single());
        }
        var evil = new HttpRequestMessage(HttpMethod.Options, "/v1/me");
        evil.Headers.Add("Origin", "https://sito-qualunque.example");
        evil.Headers.Add("Access-Control-Request-Method", "GET");
        Assert.False((await api.CreateClient().SendAsync(evil)).Headers.Contains("Access-Control-Allow-Origin"));

        // Il telefono registra il suo token per le notifiche; uscendo lo toglie
        var giulia = MobileApp("it.oasimetropolitana.app", Seed.Giulia);
        Assert.Equal(HttpStatusCode.NoContent, (await giulia.PostAsJsonAsync("/v1/notifications/devices", new { platform = "ios", token = "tok-test-123" })).StatusCode);
        Assert.Equal(1L, await api.Scalar<long>("select count(*) from app.device_tokens d join platform.native_apps a on a.id = d.native_app_id where d.token = 'tok-test-123' and a.bundle_id = 'it.oasimetropolitana.app'"));
        Assert.Equal(HttpStatusCode.BadRequest, (await giulia.PostAsJsonAsync("/v1/notifications/devices", new { platform = "symbian", token = "x" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await giulia.DeleteAsync("/v1/notifications/devices/tok-test-123")).StatusCode);
        Assert.Equal(0L, await api.Scalar<long>("select count(*) from app.device_tokens where token = 'tok-test-123'"));
    }

    [Fact]
    public async Task Ogni_dominio_carica_il_proprio_branding()
    {
        var oasi = await api.For(Seed.OasiHost).GetFromJsonAsync<JsonElement>("/v1/public/tenant-config");
        var prova = await api.For(Seed.ProvaHost).GetFromJsonAsync<JsonElement>("/v1/public/tenant-config");
        Assert.Equal("Oasi Metropolitana", oasi.GetProperty("branding").GetProperty("appName").GetString());
        Assert.Equal("Studio Prova", prova.GetProperty("branding").GetProperty("appName").GetString());
        Assert.NotEqual(oasi.GetProperty("branding").GetProperty("colors").GetProperty("primary").GetString(),
                        prova.GetProperty("branding").GetProperty("colors").GetProperty("primary").GetString());
        // Le discipline sono quelle della palestra: cerchio e tessuti per Oasi, pole dance per Prova
        Assert.Equal(["cerchio", "tessuti"], oasi.GetProperty("disciplines").EnumerateArray().Select(d => d.GetProperty("slug").GetString()));
        Assert.Equal(["pole"], prova.GetProperty("disciplines").EnumerateArray().Select(d => d.GetProperty("slug").GetString()));
    }

    [Fact]
    public async Task Manifest_PWA_distinto_per_dominio()
    {
        var a = await api.For(Seed.OasiHost).GetFromJsonAsync<JsonElement>("/v1/public/manifest.webmanifest");
        var b = await api.For(Seed.ProvaHost).GetFromJsonAsync<JsonElement>("/v1/public/manifest.webmanifest");
        Assert.Equal("Oasi", a.GetProperty("short_name").GetString());
        Assert.Equal("Prova", b.GetProperty("short_name").GetString());
        Assert.NotEqual(a.GetProperty("id").GetString(), b.GetProperty("id").GetString());
        Assert.NotEqual(a.GetProperty("theme_color").GetString(), b.GetProperty("theme_color").GetString());
    }

    [Fact]
    public async Task Dominio_sconosciuto_non_risolve_nessun_tenant()
    {
        var res = await api.For("sconosciuto.example").GetAsync("/v1/public/tenant-config");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task Senza_token_le_api_sono_chiuse()
    {
        var res = await api.For(Seed.OasiHost).GetAsync("/v1/classes");
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Utente_di_un_tenant_non_accede_a_un_altro_tenant()
    {
        // Giulia è di Oasi: sul dominio di Studio Prova viene respinta
        var res = await api.For(Seed.ProvaHost, Seed.Giulia).GetAsync("/v1/classes");
        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
        // Laura è di Studio Prova: su Oasi viene respinta
        var res2 = await api.For(Seed.OasiHost, Seed.Laura).GetAsync("/v1/lessons");
        Assert.Equal(HttpStatusCode.Forbidden, res2.StatusCode);
    }

    [Fact]
    public async Task Admin_non_vede_ne_modifica_dati_di_altri_tenant_anche_conoscendo_gli_id()
    {
        var admin = api.For(Seed.OasiHost, Seed.OasiAdmin);
        var classes = await admin.GetFromJsonAsync<JsonElement[]>("/v1/classes");
        Assert.DoesNotContain(classes!, c => c.GetProperty("id").GetGuid() == Seed.ProvaClass);

        // Tentativo di modificare la classe di Studio Prova usando il suo id: la riga non esiste per Oasi
        var put = await admin.PutAsJsonAsync($"/v1/classes/{Seed.ProvaClass}", new
        {
            name = "Hack", disciplineId = ApiFixture.Id("oasi:discipline:cerchio"), capacity = 5, weekday = 1, startTime = "10:00", endTime = "11:00",
        });
        Assert.Equal(HttpStatusCode.NotFound, put.StatusCode);
        var name = await api.Scalar<string>("select name from app.classes where id = @id", new { id = Seed.ProvaClass });
        Assert.Equal("Pole Principianti", name);
    }

    [Fact]
    public async Task Riferimenti_a_file_di_altri_tenant_rifiutati()
    {
        var prova = await api.Scalar<Guid>("select id from platform.tenants where slug = 'studio-prova'");
        var res = await api.For(Seed.OasiHost, Seed.Chiara).PostAsJsonAsync("/v1/figures", new
        {
            disciplineId = ApiFixture.Id("oasi:discipline:cerchio"), name = "Figura con file altrui", difficulty = 2,
            steps = new[] { new { imagePath = $"tenants/{prova}/figures/foto.jpg", caption = "x" } },
        });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Modulo_disattivato_bloccato_lato_server()
    {
        // Studio Prova ha il piano Essential: niente recuperi e niente archivio figure
        var laura = api.For(Seed.ProvaHost, Seed.Laura);
        var makeups = await laura.GetAsync("/v1/makeups");
        Assert.Equal(HttpStatusCode.Forbidden, makeups.StatusCode);
        Assert.Contains("module_disabled", await makeups.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.Forbidden, (await laura.GetAsync("/v1/figures")).StatusCode);
        // Lo stesso endpoint funziona per Oasi (piano Premium)
        Assert.Equal(HttpStatusCode.OK, (await api.For(Seed.OasiHost, Seed.Giulia).GetAsync("/v1/figures")).StatusCode);
    }

    [Fact]
    public async Task Me_elenca_solo_le_proprie_palestre()
    {
        var me = await api.For(Seed.OasiHost, Seed.Giulia).GetFromJsonAsync<JsonElement>("/v1/me");
        var slugs = me.GetProperty("memberships").EnumerateArray().Select(m => m.GetProperty("slug").GetString()).ToList();
        Assert.Equal(["oasi-metropolitana"], slugs);
        Assert.Equal("Giulia", me.GetProperty("profile").GetProperty("firstName").GetString());
    }
}
