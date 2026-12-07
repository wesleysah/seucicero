# Seu Cícero
Plataforma de escalas da Ética Contabilidade Sá.

## Hospedagem
Aplicação Node.js 22.16 ou superior, com SQLite em armazenamento persistente privado. Comando de início: `npm start`. Configure HTTPS antes de disponibilizar o painel.

| Variável | Uso |
|---|---|
| APP_ORIGIN | Origem HTTPS exata do site. Endereço planejado: https://seucicero.dablioagencia.com |
| DATA_DIR | Caminho absoluto privado, gravável e persistente, fora do diretório público e das pastas substituídas a cada publicação |
| PORT | Porta atribuída pela hospedagem |
| INITIAL_USERS_JSON | Opcional. Objeto JSON de usuários e senhas temporárias configurado como segredo no servidor. Remova após criar as contas. |

Também é possível cadastrar uma conta com `npm run usuario -- nome`, fornecendo a senha inicial pela entrada padrão. O primeiro login pede uma senha pessoal. A opção de manter conectado dura 30 dias. A base é compartilhada e as alterações passam por controle de versão.

Use uma cópia de segurança do programa anterior para trazer os cadastros à versão web. Os dados do escritório devem permanecer fora do repositório. Execute os testes com `npm test`.
