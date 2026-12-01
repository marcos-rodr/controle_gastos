# Marcos André — Controle Financeiro

Aplicação de controle de finanças pessoais com duas interfaces disponíveis:

1. **Versão Web / Executáveis locais (`dist/`):**
   - Linux: `dist/controle-financas-linux-amd64`
   - Windows: `dist/controle-financas-windows-amd64.exe`
   - Para compartilhar na rede local: execute com `-lan`.
   - Para recompilar: `./build.sh`

2. **Versão Desktop Java Swing + FlatLaf (`java-swing/`):**
   - Executar: `java -jar java-swing/target/MarcosAndre-Financas.jar`
   - Compilar e testar: `mvn -f java-swing/pom.xml test package`
