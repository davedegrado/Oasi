using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Oasi.Api.Tests;

/// <summary>Console di NekoAir: configurazione di base, amministratori su invito, pulizia dei dati dimostrativi.</summary>
[Collection("api")]
public sealed class ConsoleTests(ApiFixture api)
{
    private static readonly Guid Owner = Guid.Parse("eeeeeeee-0000-0000-0000-000000000002");
    private static readonly Guid Oasi = Guid.Parse("14920634-3760-5688-8c51-ae5013b84734");

    private async Task<HttpClient> Staff()
    {
        await api.Sql("insert into platform.staff (user_id, role) values (@id, 'owner') on conflict do nothing", new { id = Owner });
        return api.For("console.localhost", Owner);
    }

    private static string TokenOf(string link) => link[(link.IndexOf("token=", StringComparison.Ordinal) + 6)..];

    [Fact]
    public async Task La_console_si_apre_solo_allo_staff()
    {
        Assert.Equal(HttpStatusCode.Forbidden, (await api.For(Seed.OasiHost, Seed.OasiAdmin).GetAsync("/v1/platform/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await api.For(Seed.OasiHost, Seed.OasiAdmin).GetAsync($"/v1/platform/tenants/{Oasi}")).StatusCode);
        var me = await (await Staff()).GetFromJsonAsync<JsonElement>("/v1/platform/me");
        Assert.Equal("owner", me.GetProperty("role").GetString());
    }

    [Fact]
    public async Task Scheda_della_palestra_e_configurazione_di_base()
    {
        var staff = await Staff();
        var detail = await staff.GetFromJsonAsync<JsonElement>($"/v1/platform/tenants/{Oasi}");
        Assert.Equal("oasi-metropolitana", detail.GetProperty("tenant").GetProperty("slug").GetString());
        Assert.Contains(detail.GetProperty("admins").EnumerateArray(), a => a.GetProperty("status").GetString() == "active");
        Assert.True(detail.GetProperty("demoData").GetProperty("members").GetInt64() > 0);

        var host = "console-profilo.localhost";
        await api.Sql("insert into platform.domains (tenant_id, hostname, kind) values (@t, @host, 'custom') on conflict do nothing", new { t = Oasi, host });
        var res = await staff.PutAsJsonAsync($"/v1/platform/tenants/{Oasi}/profile", new
        {
            displayName = "Oasi Metropolitana", legalName = "Oasi Metropolitana ASD APS", appName = "Oasi Metropolitana", shortName = "Oasi",
            colors = new Dictionary<string, string> { ["primary"] = "#5A7D5A" },
            contacts = new Dictionary<string, string?> { ["phone"] = "+39 000 000 0000", ["website"] = "" },
        });
        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        var cfg = await api.For(host).GetFromJsonAsync<JsonElement>("/v1/public/tenant-config");
        Assert.Equal("+39 000 000 0000", cfg.GetProperty("branding").GetProperty("contacts").GetProperty("phone").GetString());

        Assert.Equal(HttpStatusCode.BadRequest, (await staff.PutAsJsonAsync($"/v1/platform/tenants/{Oasi}/profile", new
        {
            displayName = "Oasi", legalName = "Oasi", appName = "Oasi", shortName = "Oasi", colors = new Dictionary<string, string> { ["primary"] = "rosso" },
        })).StatusCode);
        // L'amministratrice della palestra non può cambiare la configurazione di base
        Assert.Equal(HttpStatusCode.Forbidden, (await api.For(Seed.OasiHost, Seed.OasiAdmin).PutAsJsonAsync($"/v1/platform/tenants/{Oasi}/profile", new
        {
            displayName = "X", legalName = "X", appName = "X", shortName = "X",
        })).StatusCode);
    }

    [Fact]
    public async Task Amministratrice_invitata_dalla_console_crea_la_password_ed_entra()
    {
        var staff = await Staff();
        var email = "segreteria.console@example.com";
        var created = await staff.PostAsJsonAsync($"/v1/platform/tenants/{Oasi}/admins", new { email, firstName = "Anna", lastName = "Segreteria" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var link = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("link").GetString()!;
        Assert.StartsWith("https://oasimetropolitana.nekoair.com/invito?token=", link);
        var token = TokenOf(link);

        var detail = await staff.GetFromJsonAsync<JsonElement>($"/v1/platform/tenants/{Oasi}");
        Assert.Contains(detail.GetProperty("admins").EnumerateArray(), a => a.GetProperty("email").GetString() == email && a.GetProperty("status").GetString() == "invited");

        // Pagina dell'invito (senza accesso): a chi è rivolto
        var anon = api.For(Seed.OasiHost);
        var preview = await anon.GetFromJsonAsync<JsonElement>($"/v1/invitations/preview?token={token}");
        Assert.Equal(email, preview.GetProperty("email").GetString());
        Assert.Equal("Oasi Metropolitana", preview.GetProperty("gym").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync("/v1/invitations/preview?token=inventato")).StatusCode);

        // Password troppo corta, poi account creato e collegato come amministratrice
        Assert.Equal(HttpStatusCode.BadRequest, (await anon.PostAsJsonAsync("/v1/invitations/register", new { token, password = "corta" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await anon.PostAsJsonAsync("/v1/invitations/register", new { token, password = "una-password-lunga" })).StatusCode);
        var userId = api.Accounts.Users[email];
        var me = await api.For(Seed.OasiHost, userId, email).GetFromJsonAsync<JsonElement>("/v1/me");
        Assert.Contains("admin", me.GetProperty("current").GetProperty("roles").EnumerateArray().Select(r => r.GetString()));
        // L'invito vale una volta sola
        Assert.Equal(HttpStatusCode.NotFound, (await anon.PostAsJsonAsync("/v1/invitations/register", new { token, password = "una-password-lunga" })).StatusCode);

        // Revoca dalla console: niente più accesso alla palestra
        var memberId = (await staff.GetFromJsonAsync<JsonElement>($"/v1/platform/tenants/{Oasi}")).GetProperty("admins").EnumerateArray()
            .Single(a => a.GetProperty("email").GetString() == email).GetProperty("memberId").GetGuid();
        Assert.Equal(HttpStatusCode.NoContent, (await staff.DeleteAsync($"/v1/platform/tenants/{Oasi}/admins/{memberId}")).StatusCode);
        var after = await api.For(Seed.OasiHost, userId, email).GetFromJsonAsync<JsonElement>("/v1/me");
        Assert.Equal(JsonValueKind.Null, after.GetProperty("current").ValueKind);
    }

    [Fact]
    public async Task Invito_a_chi_ha_gia_un_account_si_accetta_entrando()
    {
        var staff = await Staff();
        var email = "gia.registrata@example.com";
        api.Accounts.Users[email] = Guid.NewGuid();
        var link = (await (await staff.PostAsJsonAsync($"/v1/platform/tenants/{Oasi}/admins", new { email, firstName = "Bea", lastName = "Già" }))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("link").GetString()!;
        var res = await api.For(Seed.OasiHost).PostAsJsonAsync("/v1/invitations/register", new { token = TokenOf(link), password = "una-password-lunga" });
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        Assert.Equal("account_exists", (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("type").GetString());
        var user = api.Accounts.Users[email];
        Assert.Equal(HttpStatusCode.OK, (await api.For(Seed.OasiHost, user, email).PostAsJsonAsync("/v1/invitations/accept", new { token = TokenOf(link) })).StatusCode);
    }

    [Fact]
    public async Task Pulizia_dei_dati_dimostrativi_con_conferma()
    {
        var staff = await Staff();
        var created = await staff.PostAsJsonAsync("/v1/platform/tenants", new
        {
            slug = "pulizia-test", displayName = "Pulizia Test", legalName = "Pulizia Test ASD", planCode = "studio", billingCycle = "monthly",
            hostname = "pulizia.localhost", appName = "Pulizia Test", shortName = "Pulizia",
        });
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        await api.Sql(@"
            insert into app.members (tenant_id, first_name, last_name, is_demo) values (@t, 'Demo', 'Uno', true), (@t, 'Demo', 'Due', true), (@t, 'Vera', 'Persona', false);
            insert into app.announcements (tenant_id, title, body, is_demo) values (@t, 'Prova', 'Avviso di prova', true)", new { t = id });

        Assert.Equal(HttpStatusCode.BadRequest, (await staff.PostAsJsonAsync($"/v1/platform/tenants/{id}/demo-data/clear", new { confirmSlug = "sbagliato" })).StatusCode);
        var res = await staff.PostAsJsonAsync($"/v1/platform/tenants/{id}/demo-data/clear", new { confirmSlug = "pulizia-test" });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, body.GetProperty("members").GetInt32());
        Assert.Equal(1, body.GetProperty("announcements").GetInt32());
        Assert.Equal(1L, await api.Scalar<long>("select count(*) from app.members where tenant_id = @t", new { t = id }));
    }

    [Fact]
    public async Task La_pulizia_della_palestra_pilota_regge_tutti_i_vincoli()
    {
        // Prova in una transazione annullata: i dati dimostrativi di Oasi restano per gli altri test
        await api.Sql(@"
            begin;
            select set_config('app.tenant_id', @t, true);
            delete from app.feedback where author_member_id in (select id from app.members where is_demo and tenant_id = @tid);
            delete from app.events where is_demo and tenant_id = @tid;
            delete from app.announcements where is_demo and tenant_id = @tid;
            delete from app.members where is_demo and tenant_id = @tid;
            rollback;", new { t = Oasi.ToString(), tid = Oasi });
    }
}
