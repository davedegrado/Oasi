using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace Oasi.Api.Tests;

/// <summary>Documenti verificati dalla segreteria (documents.mode = "admin_check"): flag "in regola" con scadenza, senza file.</summary>
[Collection("api")]
public sealed class DocumentCheckTests(ApiFixture api)
{
    [Fact]
    public async Task La_segreteria_segna_i_documenti_in_regola_con_la_scadenza_e_gli_atleti_non_caricano()
    {
        var admin = api.For(Seed.OasiHost, Seed.OasiAdmin);
        var giulia = api.For(Seed.OasiHost, Seed.Giulia);
        // Una tipologia obbligatoria per Giulia, con scadenza
        var missing = (await admin.GetFromJsonAsync<JsonElement>($"/v1/members/{Seed.GiuliaMember}/documents")).GetProperty("missing").EnumerateArray().ToList();
        var type = missing.First(t => t.GetProperty("requiredCount").GetInt32() == 1);
        var typeId = type.GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync("/v1/settings", new { documents = new { mode = "admin_check" } })).StatusCode);
        try
        {
            // L'atleta non carica più file
            var form = new MultipartFormDataContent();
            var file = new ByteArrayContent(Encoding.UTF8.GetBytes("certificato"));
            file.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
            form.Add(file, "file", "certificato.pdf");
            form.Add(new StringContent(typeId.ToString()), "typeId");
            form.Add(new StringContent("2030-12-31"), "expiresOn");
            Assert.Equal(HttpStatusCode.Forbidden, (await giulia.PostAsync("/v1/documents", form)).StatusCode);

            // Scadenza obbligatoria se la tipologia la chiede; un'insegnante non può segnare documenti
            if (type.GetProperty("expiryRequired").GetBoolean())
                Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/v1/members/{Seed.GiuliaMember}/document-checks/{typeId}", new { })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await api.For(Seed.OasiHost, Seed.Chiara).PutAsJsonAsync($"/v1/members/{Seed.GiuliaMember}/document-checks/{typeId}", new { expiresOn = "2030-06-30" })).StatusCode);

            // La segreteria lo segna in regola: non è più mancante, l'atleta lo vede approvato e senza file
            Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/v1/members/{Seed.GiuliaMember}/document-checks/{typeId}", new { expiresOn = "2030-06-30" })).StatusCode);
            var mine = await giulia.GetFromJsonAsync<JsonElement>($"/v1/members/{Seed.GiuliaMember}/documents");
            Assert.DoesNotContain(mine.GetProperty("missing").EnumerateArray(), t => t.GetProperty("id").GetGuid() == typeId);
            var doc = mine.GetProperty("documents").EnumerateArray().Single(d => d.GetProperty("typeId").GetGuid() == typeId);
            Assert.Equal("approved", doc.GetProperty("status").GetString());
            Assert.Equal("2030-06-30", doc.GetProperty("expiresOn").GetString());
            Assert.Equal("admin_check", doc.GetProperty("signatureMethod").GetString());
            Assert.False(doc.GetProperty("fileAvailable").GetBoolean());

            // Correzione: una nuova verifica sostituisce la precedente (resta nello storico)
            Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/v1/members/{Seed.GiuliaMember}/document-checks/{typeId}", new { expiresOn = "2031-01-31" })).StatusCode);
            Assert.Equal(2L, await api.Scalar<long>("select count(*) from app.documents where member_id = @m and type_id = @t and signature_method = 'admin_check'", new { m = Seed.GiuliaMember, t = typeId }));

            // Annullata: il documento torna mancante
            Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/v1/members/{Seed.GiuliaMember}/document-checks/{typeId}")).StatusCode);
            var after = await admin.GetFromJsonAsync<JsonElement>($"/v1/members/{Seed.GiuliaMember}/documents");
            Assert.Contains(after.GetProperty("missing").EnumerateArray(), t => t.GetProperty("id").GetGuid() == typeId);
            Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/v1/settings", new { documents = new { mode = "altro" } })).StatusCode);
        }
        finally
        {
            await admin.PutAsJsonAsync("/v1/settings", new { documents = new { mode = "upload" } });
            await api.Sql("delete from app.document_events where document_id in (select id from app.documents where member_id = @m and signature_method = 'admin_check')", new { m = Seed.GiuliaMember });
            await api.Sql("delete from app.documents where member_id = @m and signature_method = 'admin_check'", new { m = Seed.GiuliaMember });
        }
    }
}
