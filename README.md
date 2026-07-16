# RAG-LangChain 企业级知识库问答系统

基于 **LangChain** + **DeepSeek-V4** 的电商商品知识库智能问答平台，支持多用户多会话、流式对话、知识库隔离、权限管理等企业级功能。

## 功能特性

### 核心功能
- 🔍 **RAG 知识库问答**：基于 LangChain 构建检索增强生成流水线，流式输出回答
- 📎 **引用溯源**：回答自动标注引用编号，点击直达知识库原文片段
- 👥 **多用户多会话**：JWT 认证，每用户独立对话历史，会话持久化
- 📁 **知识库管理**：支持 PDF / Word / Markdown / TXT / CSV 文档上传解析
- 🔒 **权限控制**：管理员/普通用户角色隔离，管理员专有系统概览和用户管理
- 🏠 **个人中心**：每用户独立知识库空间，上传管理个人文档，修改昵称和密码

### RAG 引擎
```
用户问题 → Query Rewriting → 向量检索(MMR) → 上下文拼接 → DeepSeek-V4 流式生成 → 答案+引用
```
- **Query Rewriting**：结合对话历史改写查询，提升检索命中率
- **MMR 检索**：最大边际相关性算法，平衡检索的相关性与多样性
- **中文嵌入**：BAAI/bge-small-zh-v1.5 本地向量化，无需额外 API
- **流式输出**：SSE (Server-Sent Events) 逐 token 推送

### 企业级特性
- 知识库按用户隔离，每人独立"房间"
- Redis 限流保护 + 问答缓存（可选启用）
- 异步高速 IO，数据库连接池
- 管理员可查看全局文档、用户管理、系统 Dashboard 图表

## 技术架构

```
┌──────────────────────────────────────────┐
│             React 18 + Ant Design 5       │
│              TypeScript + Vite             │
└──────────────────┬───────────────────────┘
                   │ HTTP/SSE
┌──────────────────▼───────────────────────┐
│              FastAPI (Python)              │
│  ┌──────────┐ ┌────────┐ ┌────────────┐  │
│  │ Auth JWT │ │  RAG   │ │ 知识库管理  │  │
│  └──────────┘ └────────┘ └────────────┘  │
│  ┌──────────────────────────────────────┐ │
│  │     LangChain (LCEL Chain)            │ │
│  └──────────────────────────────────────┘ │
└──────┬──────────┬──────────┬──────────────┘
       │          │          │
┌──────▼──┐ ┌─────▼────┐ ┌──▼──────────┐
│PostgreSQL│ │ ChromaDB │ │   Redis      │
│ / SQLite │ │ (向量库)  │ │  (可选)      │
└──────────┘ └──────────┘ └──────────────┘
```

### 技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 前端 | React 18 + TypeScript + Ant Design 5 + Zustand | SPA 单页应用 |
| 后端 | FastAPI + SQLAlchemy 2.0 async | 异步高性能 Web 框架 |
| AI | LangChain + DeepSeek-V4 + BGE Embedding | RAG 编排 + 本地嵌入 |
| 向量库 | ChromaDB | 向量存储与相似度检索 |
| 数据库 | PostgreSQL（生产）/ SQLite（本地开发） | 关系数据存储 |
| 缓存 | Redis（可选） | 限流 + 问答缓存 |
| 认证 | JWT (python-jose) + bcrypt | 无状态认证 |

## 快速开始

### 前置条件
- Python ≥ 3.12
- Node.js ≥ 20
- DeepSeek API Key（[申请地址](https://platform.deepseek.com)）

### 1. 克隆项目

```bash
git clone https://github.com/UnstoppableWater/RAG-LangChain.git
cd RAG-LangChain
```

### 2. 配置环境变量

```bash
# 方法一：设置系统环境变量（推荐，无需修改配置文件）
# Windows: setx DEEPSEEK_API_KEY "sk-xxxxxxxxxxxxxxxx"
# Linux/Mac: export DEEPSEEK_API_KEY="sk-xxxxxxxxxxxxxxxx"

# 方法二：修改 backend/.env 文件
# 编辑 backend/.env
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxx
```

### 3. 安装依赖

```bash
# 后端
cd backend
pip install -r requirements.txt

# 前端
cd ../frontend
npm install
```

### 4. 启动服务

**终端 1 - 启动后端：**
```bash
cd backend
uvicorn app.main:app --reload --port 8001
```
首次启动会自动下载嵌入模型（约 100MB），请耐心等待。

**终端 2 - 启动前端：**
```bash
cd frontend
npm run dev
```

### 5. 访问系统

| 服务 | 地址 |
|------|------|
| 前端页面 | http://localhost:3000 |
| API 文档 (Swagger) | http://localhost:8001/docs |

### 默认管理员

| 用户名 | 密码 |
|--------|------|
| admin | 123456 |

> 首次启动自动创建管理员账号。

### Docker 部署（可选）

```bash
docker-compose up -d
```

## 项目结构

```
RAG-LangChain/
├── backend/
│   ├── app/
│   │   ├── api/              # FastAPI 路由
│   │   │   ├── auth.py       # 认证（登录/注册/修改密码）
│   │   │   ├── chat.py       # 问答接口（SSE 流式）
│   │   │   ├── conversations.py  # 会话管理
│   │   │   ├── knowledge.py  # 知识库管理
│   │   │   └── users.py      # 用户管理
│   │   ├── core/             # 核心配置
│   │   │   ├── config.py     # 应用配置
│   │   │   ├── security.py   # JWT + 密码加密
│   │   │   ├── database.py   # 数据库连接
│   │   │   ├── deps.py       # 依赖注入（认证中间件）
│   │   │   └── redis_client.py  # Redis 客户端
│   │   ├── models/           # SQLAlchemy 数据模型
│   │   ├── schemas/          # Pydantic 请求/响应模型
│   │   ├── services/         # 业务逻辑层
│   │   ├── rag/              # RAG 核心模块
│   │   │   ├── loader.py     # 文档加载器
│   │   │   ├── splitter.py   # 文档分割器
│   │   │   ├── embedder.py   # 嵌入模型
│   │   │   ├── retriever.py  # 检索器（MMR）
│   │   │   ├── chain.py      # LCEL 流水线
│   │   │   └── prompts.py    # Prompt 模板
│   │   └── main.py           # FastAPI 入口
│   ├── alembic/              # 数据库迁移
│   ├── .env                  # 环境变量（不提交 Git）
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Chat.tsx          # 知识库问答页面
│   │   │   ├── KnowledgeBase.tsx # 知识库管理（管理员）
│   │   │   ├── Dashboard.tsx     # 系统概览（管理员）
│   │   │   ├── UserManagement.tsx# 用户管理（管理员）
│   │   │   ├── Profile.tsx       # 个人中心
│   │   │   ├── Login.tsx         # 登录
│   │   │   └── Register.tsx      # 注册
│   │   ├── components/       # 公共组件
│   │   ├── stores/           # Zustand 状态管理
│   │   └── api/              # API 客户端
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
└── README.md
```

## API 接口

### 认证
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/register | 用户注册 |
| POST | /api/auth/login | 用户登录 |
| POST | /api/auth/refresh | 刷新令牌 |
| PUT | /api/auth/password | 修改密码 |
| GET | /api/auth/me | 获取当前用户 |

### 问答
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/chat/query | 发送问题（SSE 流式） |
| POST | /api/chat/message/{id}/feedback | 回答反馈 |

### 会话
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/conversations | 会话列表 |
| POST | /api/conversations | 创建会话 |
| PUT | /api/conversations/{id} | 重命名会话 |
| DELETE | /api/conversations/{id} | 删除会话 |
| GET | /api/conversations/{id}/messages | 获取消息 |

### 知识库
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/knowledge/upload | 上传文档（所有用户） |
| GET | /api/knowledge/my/documents | 我的文档 |
| DELETE | /api/knowledge/my/documents/{id} | 删除我的文档 |
| GET | /api/knowledge/documents | 全部文档（管理员） |
| DELETE | /api/knowledge/documents/{id} | 删除文档（管理员） |
| GET | /api/knowledge/stats | 知识库统计（管理员） |

### 用户
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/users | 用户列表（管理员） |
| DELETE | /api/users/{id} | 删除用户（管理员） |
| GET | /api/users/me | 个人信息 |
| PUT | /api/users/me/profile | 更新个人资料 |

## 开发说明

- **本地开发模式**：`backend/.env` 中设置 `USE_SQLITE=true`，自动使用 SQLite 替代 PostgreSQL，无需安装任何数据库
- **嵌入模型**：首次运行自动从 HuggingFace 下载 `BAAI/bge-small-zh-v1.5`，后续启动直接加载
- **API Key**：仅需 DeepSeek API Key 即可，嵌入模型本地运行不消耗 API 额度
- **端口**：后端默认 8001，前端 3000；Vite 自动代理 `/api` 请求到后端

## License

MIT License
