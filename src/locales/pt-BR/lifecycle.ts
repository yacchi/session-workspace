import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyPtBR: LifecycleCopy = {
  loading: "Carregando ações do ciclo de vida…",
  empty: "Nenhuma ação do ciclo de vida de função gerenciada está disponível.",
  failure:
    "Não foi possível carregar as ações do ciclo de vida com segurança. Use o fluxo nativo da AWS.",
  success: "Ações do ciclo de vida carregadas.",
  active: "Ativa",
  expired: "Expirada",
  inactive: "Inativa",
  manual:
    "Use a fonte configurada para concluir manualmente o Alternar função da AWS; depois volte à guia original e recarregue-a.",
  different:
    "A AWS recuperou a função em outra posição de sessão. Confirme novamente para abrir a página preservada nessa posição verificada.",
  acting: {
    signOut: {
      pending: "Saindo…",
      "awaiting-sign-in":
        "Sair exige um login no Identity Center. Aprove-o na janela que foi aberta e a saída continua.",
      completed: "Você saiu.",
      "handed-off":
        "Transferido para a AWS. Continue na página que foi aberta.",
      failed: "Não foi possível sair.",
    },
    resume: {
      pending: "Recuperando a sessão…",
      "awaiting-sign-in":
        "Recuperar a sessão exige um login no Identity Center. Aprove-o na janela que foi aberta e a recuperação continua.",
      completed: "A sessão foi recuperada.",
      "handed-off":
        "Transferido para a AWS. Continue na página que foi aberta.",
      failed: "Não foi possível recuperar a sessão.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Você pode executar novamente.",
  actingNoRetry: "Esta ação não é mais oferecida.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED:
      "O Identity Center precisa ser conectado novamente.",
    ISSUE_NOT_ISSUABLE: "Esta função não pode ser aberta por emissão.",
    ISSUE_SESSION_LIMIT:
      "A AWS já mantém o número máximo de sessões permitido.",
    ISSUE_UNREACHABLE: "A AWS ou o Identity Center não respondeu.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint:
    "Abra a página de configurações para ver os detalhes.",
  signOut: "Sair da função",
  reactivate: "Reativar função",
  returnToWorking: "Voltar à função de trabalho",
  showManual: "Mostrar etapas de recuperação manual",
  confirmDifferent: "Abrir a página na sessão verificada",
  stateLine: (state: string) => `Estado: ${state}`,
  actionsFor: (label: string) => `Ações para ${label}`,
};
