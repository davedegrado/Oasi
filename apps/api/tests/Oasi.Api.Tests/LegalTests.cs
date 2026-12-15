using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Oasi.Api.Tests;

/// <summary>Accettazione di termini e informativa privacy: per versione, con 409 se l'app propone un testo superato.</summary>
[Collection("api")]
public sealed class LegalTests(ApiFixture api)
{
    [Fact]
    public async Task L_accettazione_vale_per_la_versione_in_vigore()
    {
        var user = Guid.NewGuid();
        var client = api.For(Seed.OasiHost, user);
        var status = await client.GetFromJsonAsync<JsonElement>("/v1/legal/status");
        var terms = status.GetProperty("terms").GetProperty("version").GetString()!;
        var privacy = status.GetProperty("privacy").GetProperty("version").GetString()!;
        Assert.False(status.GetProperty("terms").GetProperty("accepted").GetBoolean());
        Assert.False(status.GetProperty("privacy").GetProperty("accepted").GetBoolean());

        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync("/v1/legal/accept", new { termsVersion = "2000-01-01", privacyVersion = privacy })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/v1/legal/accept", new { termsVersion = terms, privacyVersion = privacy })).StatusCode);
        // Ripetere non fa danni
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/v1/legal/accept", new { termsVersion = terms, privacyVersion = privacy })).StatusCode);

        status = await client.GetFromJsonAsync<JsonElement>("/v1/legal/status");
        Assert.True(status.GetProperty("terms").GetProperty("accepted").GetBoolean());
        Assert.True(status.GetProperty("privacy").GetProperty("accepted").GetBoolean());
        Assert.Equal(2L, await api.Scalar<long>("select count(*) from platform.legal_acceptances where user_id = @user", new { user }));

        // Senza accesso: 401
        Assert.Equal(HttpStatusCode.Unauthorized, (await api.For(Seed.OasiHost).GetAsync("/v1/legal/status")).StatusCode);
    }
}
