// Módulo Orçamentos e OS (GOW-GARAGE.md §3).
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;
using Api.Plataforma;
using Dapper;
using Npgsql;

namespace Api.Orcamentos;

public record Orcamento(int Id, string ClienteNome, string? ClienteTelefone, string? Placa, string? Veiculo,
    string Status, decimal Total, DateTime CriadoEm, string? CriadoPor);
public record OrcamentoItem(int Id, string Tipo, int? RefId, string Descricao, decimal Quantidade, decimal ValorUnitario);

public record NovoOrcamento(string? ClienteNome, string? ClienteTelefone, string? Placa, string? Veiculo);
public record NovoItem(string? Tipo, int? RefId, string? Descricao, decimal Quantidade, decimal ValorUnitario);
public record NovoStatus(string? Status);

// Só os campos das listas de GET /api/pecas e /api/servicos que a tela usa (INTEGRACAO.md).
// Não chamar de Pagina<T>: campo com o nome do tipo não compila (CS0542).
public record PecaResumo(int Id, string Codigo, string Nome, decimal PrecoVenda, int Quantidade);
public record ServicoResumo(int Id, string Nome, string? Categoria, int TempoEstimadoMin, decimal Valor);
public record Paginado<T>(List<T> Itens, int Pagina, int Tamanho, int Total);

public static class OrcamentosEndpoints
{
    private static readonly Regex PlacaValida = new(@"^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$", RegexOptions.Compiled);

    private const string Colunas =
        "id, cliente_nome, cliente_telefone, placa, veiculo, status, total, criado_em, criado_por";

    // Transições do POST /status. "aprovado" só pelo /aprovar (lança no Financeiro).
    private static readonly Dictionary<string, string> Proximo = new()
    {
        ["em_execucao"] = "aprovado",
        ["pronto"] = "em_execucao",
        ["entregue"] = "pronto",
        ["recusado"] = "rascunho",
    };

    public static void MapOrcamentos(this WebApplication app)
    {
        var leitura = app.MapGroup("/api/orcamentos").WithTags("Orçamentos");
        // convidado só lê; lançar no Financeiro exige admin ou grupo
        var escrita = app.MapGroup("/api/orcamentos").WithTags("Orçamentos")
            .RequireAuthorization(p => p.RequireRole("admin", "grupo"));

        leitura.MapGet("/", async (NpgsqlDataSource db, string? status, string? placa, int pagina = 1, int tamanho = 20) =>
        {
            pagina = Math.Max(pagina, 1);
            tamanho = Math.Clamp(tamanho, 1, 100);
            const string filtro = "where (@status::text is null or status = @status) " +
                                  "and (@placa::text is null or upper(placa) = upper(@placa))";
            var p = new { status, placa, tamanho, offset = (pagina - 1) * tamanho };

            await using var c = await db.OpenConnectionAsync();
            var itens = await c.QueryAsync<Orcamento>(
                $"select {Colunas} from orcamentos {filtro} order by id desc limit @tamanho offset @offset", p);
            var total = await c.ExecuteScalarAsync<int>($"select count(*) from orcamentos {filtro}", p);
            return Results.Ok(new { itens, pagina, tamanho, total });
        });

        // Busca em Peças / Serviços para preencher o item. Nunca falha: módulo fora → lista vazia + aviso.
        leitura.MapGet("/buscar-peca", (string? busca, OutrosModulos outros) =>
            BuscarNoModulo<PecaResumo>(outros, "pecas", "api/pecas", busca, "Peças fora do ar — digite o item."));
        leitura.MapGet("/buscar-servico", (string? busca, OutrosModulos outros) =>
            BuscarNoModulo<ServicoResumo>(outros, "servicos", "api/servicos", busca, "Serviços fora do ar — digite o item."));

        // O Financeiro usa clienteNome, total, status, placa e veiculo daqui ("buscar do orçamento").
        leitura.MapGet("/{id:int}", async (int id, NpgsqlDataSource db) =>
        {
            await using var c = await db.OpenConnectionAsync();
            var o = await Buscar(c, id);
            if (o is null) return Results.NotFound();
            var itens = await c.QueryAsync<OrcamentoItem>(
                "select id, tipo, ref_id, descricao, quantidade, valor_unitario from orcamento_itens " +
                "where orcamento_id = @id order by id", new { id });
            return Results.Ok(new
            {
                o.Id, o.ClienteNome, o.ClienteTelefone, o.Placa, o.Veiculo, o.Status, o.Total,
                o.CriadoEm, o.CriadoPor, itens,
            });
        });

        escrita.MapPost("/", async (NovoOrcamento novo, NpgsqlDataSource db, ClaimsPrincipal user) =>
        {
            var erros = new Dictionary<string, string[]>();
            if (string.IsNullOrWhiteSpace(novo.ClienteNome)) erros["clienteNome"] = ["obrigatório"];
            // placa opcional; se vier, padrão antigo (ABC1234) ou Mercosul (ABC1D23), sem espaço/hífen
            var placa = string.IsNullOrWhiteSpace(novo.Placa)
                ? null
                : Regex.Replace(novo.Placa, @"[\s-]+", "").ToUpperInvariant();
            if (placa is not null && !PlacaValida.IsMatch(placa))
                erros["placa"] = ["formato inválido (ABC1234 ou ABC1D23)"];
            if (erros.Count > 0) return Results.ValidationProblem(erros);

            await using var c = await db.OpenConnectionAsync();
            var o = await c.QuerySingleAsync<Orcamento>(
                "insert into orcamentos (cliente_nome, cliente_telefone, placa, veiculo, criado_por) " +
                $"values (@ClienteNome, @ClienteTelefone, @placa, @Veiculo, @login) returning {Colunas}",
                new { ClienteNome = novo.ClienteNome!.Trim(), novo.ClienteTelefone, placa, novo.Veiculo,
                      login = user.Identity?.Name });
            return Results.Created($"/api/orcamentos/{o.Id}", o);
        });

        escrita.MapPost("/{id:int}/itens", async (int id, NovoItem item, NpgsqlDataSource db) =>
        {
            var erros = new Dictionary<string, string[]>();
            if (item.Tipo is not ("peca" or "servico")) erros["tipo"] = ["peca ou servico"];
            if (string.IsNullOrWhiteSpace(item.Descricao)) erros["descricao"] = ["obrigatório"];
            if (item.Quantidade <= 0) erros["quantidade"] = ["maior que zero"];
            if (item.ValorUnitario < 0) erros["valorUnitario"] = ["não pode ser negativo"];
            if (erros.Count > 0) return Results.ValidationProblem(erros);

            await using var c = await db.OpenConnectionAsync();
            await using var tx = await c.BeginTransactionAsync();
            var problema = await SoRascunho(c, id);
            if (problema is not null) return problema;

            var novo = await c.QuerySingleAsync<OrcamentoItem>(
                "insert into orcamento_itens (orcamento_id, tipo, ref_id, descricao, quantidade, valor_unitario) " +
                "values (@id, @Tipo, @RefId, @Descricao, @Quantidade, @ValorUnitario) " +
                "returning id, tipo, ref_id, descricao, quantidade, valor_unitario",
                new { id, item.Tipo, item.RefId, Descricao = item.Descricao!.Trim(), item.Quantidade, item.ValorUnitario });
            await RecalcularTotal(c, id);
            await tx.CommitAsync();
            return Results.Created($"/api/orcamentos/{id}/itens/{novo.Id}", novo);
        });

        escrita.MapDelete("/{id:int}/itens/{itemId:int}", async (int id, int itemId, NpgsqlDataSource db) =>
        {
            await using var c = await db.OpenConnectionAsync();
            await using var tx = await c.BeginTransactionAsync();
            var problema = await SoRascunho(c, id);
            if (problema is not null) return problema;

            var apagados = await c.ExecuteAsync(
                "delete from orcamento_itens where id = @itemId and orcamento_id = @id", new { id, itemId });
            if (apagados == 0) return Results.NotFound();
            await RecalcularTotal(c, id);
            await tx.CommitAsync();
            return Results.NoContent();
        });

        escrita.MapPost("/{id:int}/aprovar", async (int id, NpgsqlDataSource db, OutrosModulos outros, ILogger<Orcamento> log) =>
        {
            await using var c = await db.OpenConnectionAsync();
            // where status = 'rascunho': duas aprovações ao mesmo tempo -> só uma passa
            var o = await c.QuerySingleOrDefaultAsync<Orcamento>(
                $"update orcamentos set status = 'aprovado' where id = @id and status = 'rascunho' " +
                $"and total > 0 returning {Colunas}", new { id });
            if (o is null)
            {
                var atual = await Buscar(c, id);
                if (atual is null) return Results.NotFound();
                return atual.Status != "rascunho"
                    ? Results.Problem(title: "Status inválido", detail: $"Orçamento {id} está '{atual.Status}'.", statusCode: 409)
                    : Results.Problem(title: "Orçamento sem itens", detail: $"Orçamento {id} tem total zero.", statusCode: 409);
            }
            log.LogInformation("Orçamento {OrcamentoId} aprovado, total {Total}", id, o.Total);

            // Financeiro é idempotente por orcamentoId; sem "vencimento" vence hoje.
            var r = await outros.PostAsync<JsonElement?>("financeiro", "api/recebimentos", new
            {
                orcamentoId = o.Id,
                cliente = o.ClienteNome,
                descricao = $"Orçamento #{o.Id}",
                valor = o.Total,
            });
            return Results.Ok(new { orcamento = o, aviso = r.Ok ? null : $"Lançar no financeiro: {r.Aviso}" });
        });

        escrita.MapPost("/{id:int}/status", async (int id, NovoStatus novo, NpgsqlDataSource db) =>
        {
            if (novo.Status is null || !Proximo.TryGetValue(novo.Status, out var de))
                return Results.ValidationProblem(new Dictionary<string, string[]>
                    { ["status"] = [$"um de: {string.Join(", ", Proximo.Keys)}"] });

            await using var c = await db.OpenConnectionAsync();
            var o = await c.QuerySingleOrDefaultAsync<Orcamento>(
                $"update orcamentos set status = @para where id = @id and status = @de returning {Colunas}",
                new { id, para = novo.Status, de });
            if (o is not null) return Results.Ok(o);

            var atual = await Buscar(c, id);
            return atual is null
                ? Results.NotFound()
                : Results.Problem(title: "Transição inválida",
                    detail: $"Orçamento {id} está '{atual.Status}'; para '{novo.Status}' precisa estar '{de}'.", statusCode: 409);
        });
    }

    private static async Task<IResult> BuscarNoModulo<T>(OutrosModulos outros, string modulo, string caminho,
        string? busca, string avisoFora)
    {
        busca = busca?.Trim();
        if (busca is null || busca.Length < 2)
            return Results.Ok(new { itens = Array.Empty<T>(), aviso = (string?)null });
        var r = await outros.GetAsync<Paginado<T>>(modulo, $"{caminho}?busca={Uri.EscapeDataString(busca)}&tamanho=10");
        return r.Ok && r.Dados is not null
            ? Results.Ok(new { itens = r.Dados.Itens, aviso = (string?)null })
            : Results.Ok(new { itens = Array.Empty<T>(), aviso = avisoFora });
    }

    private static Task<Orcamento?> Buscar(NpgsqlConnection c, int id) =>
        c.QuerySingleOrDefaultAsync<Orcamento>($"select {Colunas} from orcamentos where id = @id", new { id });

    // Trava a linha do orçamento até o fim da transação (itens só mudam em rascunho).
    private static async Task<IResult?> SoRascunho(NpgsqlConnection c, int id)
    {
        var status = await c.QuerySingleOrDefaultAsync<string>(
            "select status from orcamentos where id = @id for update", new { id });
        if (status is null) return Results.NotFound();
        return status == "rascunho"
            ? null
            : Results.Problem(title: "Orçamento fechado", detail: $"Orçamento {id} está '{status}'; itens só mudam em rascunho.", statusCode: 409);
    }

    private static Task RecalcularTotal(NpgsqlConnection c, int id) =>
        c.ExecuteAsync("update orcamentos set total = coalesce((select sum(quantidade * valor_unitario) " +
                       "from orcamento_itens where orcamento_id = @id), 0) where id = @id", new { id });
}
