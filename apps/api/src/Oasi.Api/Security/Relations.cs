using System.Data;
using Dapper;
using Oasi.Api.Infrastructure;

namespace Oasi.Api.Security;

/// <summary>Controlli sulle relazioni: insegnante ↔ classe, genitore ↔ figlio.</summary>
public static class Relations
{
    public static Task<bool> TeachesClass(IDbConnection c, IDbTransaction tx, Member m, Guid classId) =>
        c.ExecuteScalarAsync<bool>("select exists(select 1 from app.class_teachers where class_id = @classId and member_id = @memberId)",
            new { classId, memberId = m.MemberId }, tx);

    /// <summary>
    /// L'insegnante segue questa persona? Sì se è iscritta (approvata) a una sua classe, oppure se l'insegnante
    /// sostituisce in una lezione a cui la persona è attesa: dall'assegnazione della sostituzione fino al giorno
    /// dopo la lezione, poi l'accesso si chiude da solo.
    /// </summary>
    public static Task<bool> TeachesMember(IDbConnection c, IDbTransaction tx, Member m, Guid memberId) =>
        c.ExecuteScalarAsync<bool>(@"select
            exists(select 1 from app.enrollments e join app.class_teachers ct on ct.class_id = e.class_id
                   where e.member_id = @memberId and e.status = 'approved' and ct.member_id = @me)
            or exists(select 1 from app.lessons l
                   where l.substitute_member_id = @me and l.status <> 'cancelled' and l.date >= app.tenant_today() - 1
                     and (exists(select 1 from app.enrollments e where e.class_id = l.class_id and e.member_id = @memberId and e.status = 'approved')
                          or exists(select 1 from app.makeup_requests r where r.target_lesson_id = l.id and r.member_id = @memberId and r.status = 'approved')
                          or exists(select 1 from app.lesson_bookings b where b.lesson_id = l.id and b.member_id = @memberId and b.status = 'booked')))",
            new { memberId, me = m.MemberId }, tx);

    /// <summary>Admin, oppure insegnante assegnato alla classe.</summary>
    public static async Task EnsureCanManageClass(IDbConnection c, IDbTransaction tx, Member m, Guid classId)
    {
        if (m.IsAdmin) return;
        if (m.IsTeacher && await TeachesClass(c, tx, m, classId)) return;
        throw ApiException.Forbidden("Puoi gestire solo le classi che ti sono assegnate.");
    }

    /// <summary>Admin, insegnante della classe, oppure insegnante che sostituisce in quella lezione.</summary>
    public static async Task EnsureCanManageLesson(IDbConnection c, IDbTransaction tx, Member m, Guid lessonId, Guid classId)
    {
        if (m.IsAdmin) return;
        if (m.IsTeacher && await TeachesClass(c, tx, m, classId)) return;
        if (m.IsTeacher && await c.ExecuteScalarAsync<bool>("select exists(select 1 from app.lessons where id = @lessonId and substitute_member_id = @me)",
                new { lessonId, me = m.MemberId }, tx)) return;
        throw ApiException.Forbidden("Puoi gestire solo le lezioni delle tue classi o quelle in cui sostituisci.");
    }

    /// <summary>
    /// L'utente può agire per conto di questa persona? Sé stesso, oppure genitore
    /// con il permesso richiesto, oppure admin.
    /// </summary>
    public static async Task EnsureCanActFor(IDbConnection c, IDbTransaction tx, Member m, Guid memberId, string permission)
    {
        if (m.MemberId == memberId || m.IsAdmin) return;
        var ok = await c.ExecuteScalarAsync<bool>(
            @"select exists(select 1 from app.guardianships
               where guardian_member_id = @guardian and child_member_id = @child and @permission = any(permissions))",
            new { guardian = m.MemberId, child = memberId, permission }, tx);
        if (!ok) throw ApiException.Forbidden("Puoi agire solo per te o per i figli collegati al tuo account.");
    }

    public static Task<Guid[]> ChildrenOf(IDbConnection c, IDbTransaction tx, Member m) =>
        c.QueryAsync<Guid>("select child_member_id from app.guardianships where guardian_member_id = @id", new { id = m.MemberId }, tx)
         .ContinueWith(t => t.Result.ToArray());
}
