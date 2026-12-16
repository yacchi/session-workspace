import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyPtBR: LifecycleCopy = {
  loading: "Carregando as ações…",
  empty: "Nenhuma função tem ações disponíveis.",
  failure:
    "Não foi possível carregar as ações. Use o AWS Console em vez disso.",
  success: "Ações carregadas.",
  active: "Ativa",
  expired: "Expirada",
  inactive: "Inativa",
  manual:
    "Use a fonte que você configurou para fazer manualmente o Alternar função da AWS; depois volte à guia original e recarregue-a.",
  different:
    "A AWS reabriu esta função em outra sessão. Para abrir a página original nessa sessão, clique em “Abrir a página na outra sessão”.",
  acting: {
    signOut: {
      pending: "Saindo…",
      "awaiting-sign-in":
        "Para sair, é necessário fazer login no IAM Identity Center. Aprove na janela que foi aberta e a saída continua.",
      completed: "Você saiu.",
      "handed-off": "A página da AWS está aberta. Continue nela.",
      failed: "Não foi possível sair.",
    },
    resume: {
      pending: "Retomando…",
      "awaiting-sign-in":
        "Para retomar, é necessário fazer login no IAM Identity Center. Aprove na janela que foi aberta e a retomada continua.",
      completed: "Retomada.",
      "handed-off": "A página da AWS está aberta. Continue nela.",
      failed: "Não foi possível retomar.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Tente novamente.",
  actingNoRetry: "Esta ação não está mais disponível.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "É necessário fazer login no IAM Identity Center.",
    ISSUE_NOT_ISSUABLE: "A extensão não pode abrir esta função diretamente.",
    ISSUE_SESSION_LIMIT:
      "Você atingiu o número de sessões simultâneas que a AWS permite.",
    ISSUE_UNREACHABLE: "A AWS ou o IAM Identity Center não respondeu.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint:
    "Abra a página de configurações para ver os detalhes.",
  signOut: "Sair da função",
  reactivate: "Reabrir função",
  returnToWorking: "Voltar à função de trabalho",
  showManual: "Mostrar as etapas manuais",
  confirmDifferent: "Abrir a página na outra sessão",
  stateLine: (state: string) => `Estado: ${state}`,
  actionsFor: (label: string) => `Ações para ${label}`,
};
