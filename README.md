# 🌍 Site de Viagens - Guia de Configuração

Um site pessoal e bonito para você e sua namorada documentarem todas as suas viagens!

## ✨ Funcionalidades

- 📱 **Design Responsivo** - Funciona perfeitamente em celular e desktop
- 📄 **Visualizador de PDF** - Visualize itinerários em PDF diretamente no site
- ✅ **Lista de Itens com Checkboxes** - Organize o que levar separado por pessoa + itens comuns
- 🗺️ **Mapas Interativos** - Veja a localização de cada viagem no mapa
- 📸 **Galeria de Fotos** - Adicione e visualize fotos ilimitadas de cada viagem
- 🎨 **Interface Moderna** - Design elegante com sidebar, animações suaves
- ☁️ **Armazenamento em Nuvem** - Tudo salvo no Firebase (gratuito)

## 🚀 Como Configurar

### 1. Criar conta no Firebase (100% GRATUITO)

1. Acesse [Firebase Console](https://console.firebase.google.com/)
2. Clique em "Adicionar projeto"
3. Dê um nome ao projeto (ex: "minhas-viagens")
4. Desative o Google Analytics (opcional)
5. Clique em "Criar projeto"

### 2. Configurar Firestore Database

1. No menu lateral, clique em **"Firestore Database"**
2. Clique em **"Criar banco de dados"**
3. Escolha **"Iniciar no modo de teste"** (permite leitura/gravação por 30 dias)
4. Escolha a localização (recomendo: `southamerica-east1` para Brasil)
5. Clique em **"Ativar"**

**IMPORTANTE - Regras de Segurança:**
Depois de 30 dias, você precisará atualizar as regras. Vá em "Regras" e use:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if true;
    }
  }
}
```

⚠️ **Nota:** Estas regras permitem acesso total. Como é um site pessoal, tudo bem, mas não compartilhe as credenciais.

### 3. Configurar Storage

1. No menu lateral, clique em **"Storage"**
2. Clique em **"Começar"**
3. Escolha **"Iniciar no modo de teste"**
4. Clique em **"Concluído"**

**Regras do Storage:**
```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} {
      allow read, write: if true;
    }
  }
}
```

### 4. Obter as Credenciais do Firebase

1. No menu lateral, clique no ícone de engrenagem ⚙️ > **"Configurações do projeto"**
2. Role para baixo até **"Seus aplicativos"**
3. Clique no ícone **</>** (Web)
4. Registre o app com um apelido (ex: "Site de Viagens")
5. **NÃO** marque "Firebase Hosting"
6. Clique em **"Registrar app"**
7. **COPIE** todo o objeto `firebaseConfig`

### 5. Atualizar o arquivo firebase-config.js

Abra o arquivo `firebase-config.js` e substitua as configurações:

```javascript
const firebaseConfig = {
    apiKey: "AIza...", // Cole aqui sua API Key
    authDomain: "seu-projeto.firebaseapp.com",
    projectId: "seu-projeto-id",
    storageBucket: "seu-projeto.appspot.com",
    messagingSenderId: "123456789",
    appId: "1:123456789:web:abc123"
};
```

### 6. Hospedar o Site (GRATUITO)

Você tem várias opções gratuitas:

#### Opção A: Firebase Hosting (Recomendado)

1. Instale o Firebase CLI:
```bash
npm install -g firebase-tools
```

2. Faça login:
```bash
firebase login
```

3. Na pasta do projeto, execute:
```bash
firebase init hosting
```

4. Selecione seu projeto
5. Use `.` como diretório público
6. Configure como single-page app: **Não**
7. Não sobrescrever index.html

8. Faça o deploy:
```bash
firebase deploy --only hosting
```

Seu site estará em: `https://seu-projeto.web.app`

#### Opção B: Netlify

1. Acesse [Netlify](https://www.netlify.com/)
2. Arraste a pasta do projeto para fazer upload
3. Pronto! Seu site estará no ar

#### Opção C: Vercel

1. Acesse [Vercel](https://vercel.com/)
2. Importe o projeto
3. Deploy automático

## 📖 Como Usar o Site

### Adicionar uma Viagem

1. Clique no botão **"+ Nova Viagem"** na sidebar
2. Preencha os dados:
   - Nome da viagem (ex: "Paris 2024")
   - Ano
   - Data (ex: "Janeiro 2024")
   - Descrição
   - Local (ex: "Paris, França")
   - **Nomes** (ex: "João, Maria") - Separe os nomes por vírgula! Esses nomes aparecerão na lista de itens
3. Adicione um PDF do itinerário OU uma URL do PDF
4. Adicione uma imagem de capa OU uma URL da imagem
5. Clique em **"Salvar Viagem"**

### Visualizar Itinerário em PDF

- Opção 1: Faça upload do arquivo PDF diretamente
- Opção 2: Cole a URL de um PDF hospedado (ex: Google Drive, Dropbox)
  - Para Google Drive: Compartilhe o arquivo como "Qualquer pessoa com o link" e use o link direto

### Adicionar Fotos

1. Selecione uma viagem na sidebar
2. Vá na aba **"Fotos"**
3. Clique em **"+ Adicionar Fotos"**
4. Selecione múltiplas fotos
5. Clique em **"Fazer Upload"**

### Ver o Mapa

1. Selecione uma viagem
2. Clique na aba **"Mapa"**
3. O mapa mostrará automaticamente a localização baseada no campo "Local"

### Usar a Lista de Itens (Checklist)

A lista de itens ajuda você e sua namorada a organizarem o que levar na viagem!

**Adicionar Itens:**
1. Selecione uma viagem
2. Clique na aba **"Lista de Itens"**
3. Clique em **"+ Adicionar Item"**
4. Digite o nome do item (ex: "Passaporte", "Protetor Solar")
5. Escolha a categoria:
   - **📦 Itens Comuns (Ambos)** - Coisas que vocês compartilham ou que são para ambos
   - **👤 Pessoa 1** - Itens pessoais da primeira pessoa
   - **👤 Pessoa 2** - Itens pessoais da segunda pessoa
6. Clique em **"Adicionar Item"**

**Marcar Itens:**
- Clique no checkbox ao lado do item quando já tiver colocado na mala
- Ambos podem marcar os checkboxes (é sincronizado!)
- O progresso é mostrado em tempo real (ex: "5 / 10 completos - 50%")

**Deletar Itens:**
- Passe o mouse sobre um item
- Clique no botão vermelho de lixeira que aparece

**Exemplo de organização:**
```
📦 Itens Comuns:
☐ Carregador de celular
☐ Adaptador de tomada
☐ Remédios
☑ Passaportes (já marcado!)

👤 João:
☐ Roupas (3 dias)
☐ Tênis
☑ Óculos de sol

👤 Maria:
☐ Vestidos
☐ Sandálias
☐ Maquiagem
```

## 💡 Dicas

### Para PDFs

Se você tem PDFs no seu computador:
1. Faça upload para Google Drive ou Dropbox
2. Gere um link compartilhável
3. Use esse link no campo "URL do PDF"

### Para Imagens de Capa

Recomendo usar fotos de alta qualidade:
- Tamanho ideal: 1920x1080px
- Formato: JPG ou PNG
- Pode ser uma foto da viagem ou da cidade

### Limites do Plano Gratuito do Firebase

- **Firestore:** 1 GB de armazenamento, 50.000 leituras/dia
- **Storage:** 5 GB de armazenamento, 1 GB de transferência/dia
- **Hosting:** 10 GB de transferência/mês

Para uso pessoal, isso é MAIS do que suficiente! 😊

## 🎨 Personalizações

### Mudar Cores

Abra `styles.css` e edite as variáveis no topo:

```css
:root {
    --primary-color: #4a90e2;      /* Azul principal */
    --secondary-color: #f39c12;    /* Laranja/amarelo */
    --dark-bg: #2c3e50;            /* Fundo escuro */
}
```

### Mudar Imagem do Hero

No arquivo `styles.css`, linha ~250, altere a URL da imagem:

```css
.hero-section {
    background: url('SUA_URL_AQUI') center/cover;
}
```

## 🆘 Problemas Comuns

### "Erro ao carregar viagens"
- Verifique se você configurou corretamente o `firebase-config.js`
- Verifique se o Firestore está ativado
- Verifique as regras de segurança do Firestore

### "Erro ao enviar fotos"
- Verifique se o Storage está ativado
- Verifique as regras de segurança do Storage
- Verifique o tamanho das fotos (máx. 5MB recomendado)

### PDF não carrega
- Verifique se a URL do PDF é válida e pública
- Teste a URL em uma nova aba do navegador
- Alguns PDFs podem ter restrições de CORS

### Mapa não aparece
- Verifique se o campo "Local" está preenchido corretamente
- Use formato: "Cidade, País" (ex: "Rio de Janeiro, Brasil")

## 📱 Responsivo

O site funciona perfeitamente em:
- 📱 Celulares (iOS e Android)
- 💻 Tablets
- 🖥️ Desktops

## 🔒 Segurança

Como este é um site pessoal:
- As regras do Firebase permitem acesso público
- Qualquer pessoa com o link pode ver
- Se quiser privacidade, considere adicionar autenticação Firebase

## 🤝 Suporte

Se tiver dúvidas:
1. Verifique a documentação do Firebase: https://firebase.google.com/docs
2. Revise este README
3. Verifique o console do navegador (F12) para erros

## 📝 Estrutura de Arquivos

```
├── index.html          # Página principal
├── styles.css          # Estilos e design
├── script.js           # Lógica principal
├── firebase-config.js  # Configurações do Firebase
└── README.md          # Este arquivo
```

## 🎉 Pronto!

Agora você tem um site lindo para documentar todas as suas viagens com sua namorada! Divirtam-se! ✈️❤️

---

Feito com ❤️ para guardar memórias especiais
