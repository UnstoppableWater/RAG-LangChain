import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Input,
  Button,
  List,
  Avatar,
  Typography,
  Spin,
  message,
  Popconfirm,
  Tag,
  Space,
  Empty,
  Dropdown,
  Divider,
} from "antd";
import {
  SendOutlined,
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
  UserOutlined,
  RobotOutlined,
  LikeOutlined,
  DislikeOutlined,
  FileTextOutlined,
  LoadingOutlined,
  MoreOutlined,
} from "@ant-design/icons";
import { useChatStore } from "../stores/chatStore";
import { useAuthStore } from "../stores/authStore";
import { conversationAPI, MessageItem, Citation } from "../api/conversation";
import client from "../api/client";
import ReactMarkdown from "react-markdown";

const { Text, Paragraph } = Typography;

export default function Chat() {
  const {
    conversations,
    currentConversationId,
    messages,
    streaming,
    streamingContent,
    streamingCitations,
    loadConversations,
    setCurrentConversation,
    loadMessages,
    appendStreamToken,
    setStreamCitations,
    clearStreaming,
    setStreaming,
    createConversation,
    deleteConversation,
    renameConversation,
  } = useChatStore();

  const { isAdmin } = useAuthStore();
  const [inputValue, setInputValue] = useState("");
  const [sending, setSending] = useState(false);
  const [editingConvId, setEditingConvId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<any>(null);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (currentConversationId && !streaming && !sending) {
      loadMessages(currentConversationId);
    }
  }, [currentConversationId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSend = useCallback(async () => {
    const question = inputValue.trim();
    if (!question || sending) return;

    setInputValue("");
    setSending(true);
    setStreaming(true);
    clearStreaming();

    let convId = currentConversationId;

    // Create a new conversation if none selected
    if (!convId) {
      convId = await createConversation();
    }

    // Add user message to chat immediately
    const userMsg: MessageItem = {
      id: Date.now(),
      conversation_id: convId,
      role: "user",
      content: question,
      citations: null,
      feedback: null,
      created_at: new Date().toISOString(),
    };
    useChatStore.getState().addMessage(userMsg);

    try {
      const token = localStorage.getItem("access_token");
      const response = await fetch("/api/chat/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          conversation_id: convId,
          question,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || "请求失败");
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("无法读取响应流");
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let resultConvId: number | null = null;
      let fullAnswer = "";
      let citations: any[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === "conversation_id") {
                resultConvId = data.conversation_id;
              } else if (data.type === "citations") {
                citations = data.citations;
                setStreamCitations(citations);
              } else if (data.type === "token") {
                appendStreamToken(data.content);
              } else if (data.type === "done") {
                fullAnswer = data.content || fullAnswer;
                if (data.citations.length > 0) {
                  citations = data.citations;
                }
              } else if (data.type === "error") {
                message.error(data.content);
              }
            } catch {
              // Skip parse errors
            }
          }
        }
      }

      setStreaming(false);

      // Add assistant message
      if (fullAnswer) {
        const assistantMsg: MessageItem = {
          id: Date.now() + 1,
          conversation_id: resultConvId || convId!,
          role: "assistant",
          content: fullAnswer,
          citations,
          feedback: null,
          created_at: new Date().toISOString(),
        };
        useChatStore.getState().addMessage(assistantMsg);
      }

      clearStreaming();
      loadConversations(); // Refresh titles
    } catch (error: any) {
      message.error(error.message || "发送失败");
      setStreaming(false);
      clearStreaming();
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }, [inputValue, sending, currentConversationId, streamingCitations]);

  const handleNewChat = () => {
    setCurrentConversation(null);
  };

  const submitFeedback = async (msgId: number, feedback: string) => {
    try {
      await client.post(`/api/chat/message/${msgId}/feedback`, { feedback });
      message.success(feedback === "like" ? "感谢反馈！" : "我们会继续改进");
      // Reload messages to update feedback state
      if (currentConversationId) {
        loadMessages(currentConversationId);
      }
    } catch {
      message.error("反馈提交失败");
    }
  };

  return (
    <div style={{ display: "flex", height: "100%" }}>
      {/* Left Sidebar - Conversation List */}
      <div
        style={{
          width: 280,
          borderRight: "1px solid #f0f0f0",
          display: "flex",
          flexDirection: "column",
          background: "#fff",
        }}
      >
        <div style={{ padding: "12px" }}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            block
            onClick={handleNewChat}
          >
            新建对话
          </Button>
        </div>
        <Divider style={{ margin: 0 }} />
        <div style={{ flex: 1, overflow: "auto" }}>
          <List
            dataSource={conversations}
            renderItem={(item) => (
              <List.Item
                onClick={() => setCurrentConversation(item.id)}
                style={{
                  cursor: "pointer",
                  padding: "10px 12px",
                  background:
                    currentConversationId === item.id ? "#e6f4ff" : "transparent",
                  borderBottom: "1px solid #f5f5f5",
                }}
              >
                <div style={{ flex: 1, overflow: "hidden" }}>
                  {editingConvId === item.id ? (
                    <Input
                      size="small"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onPressEnter={() => {
                        renameConversation(item.id, editTitle);
                        setEditingConvId(null);
                      }}
                      onBlur={() => {
                        renameConversation(item.id, editTitle);
                        setEditingConvId(null);
                      }}
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <Text
                      ellipsis
                      style={{
                        fontWeight:
                          currentConversationId === item.id ? 600 : 400,
                      }}
                    >
                      {item.title}
                    </Text>
                  )}
                  <br />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {item.message_count} 条消息
                  </Text>
                </div>
                <Dropdown
                  menu={{
                    items: [
                      {
                        key: "rename",
                        icon: <EditOutlined />,
                        label: "重命名",
                      },
                      {
                        key: "delete",
                        icon: <DeleteOutlined />,
                        label: "删除",
                        danger: true,
                      },
                    ],
                    onClick: ({ key, domEvent }) => {
                      domEvent.stopPropagation();
                      if (key === "rename") {
                        setEditingConvId(item.id);
                        setEditTitle(item.title);
                      } else if (key === "delete") {
                        deleteConversation(item.id);
                      }
                    },
                  }}
                  trigger={["click"]}
                >
                  <Button
                    type="text"
                    size="small"
                    icon={<MoreOutlined />}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Dropdown>
              </List.Item>
            )}
            locale={{ emptyText: <Empty description="暂无对话" /> }}
          />
        </div>
      </div>

      {/* Right Main Area - Chat */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          background: "#fff",
          maxWidth: "calc(100% - 280px)",
        }}
      >
        {/* Messages */}
        <div
          style={{
            flex: 1,
            overflow: "auto",
            padding: "24px",
          }}
        >
          {!currentConversationId && messages.length === 0 && !streaming ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                height: "100%",
              }}
            >
              <Empty description="选择或创建一个对话开始问答" />
            </div>
          ) : (
            <div style={{ maxWidth: 800, margin: "0 auto" }}>
              {messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  onFeedback={submitFeedback}
                />
              ))}
              {streaming && (
                <div style={{ marginBottom: 24 }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                    <Avatar
                      icon={<RobotOutlined />}
                      style={{ backgroundColor: "#1677ff", flexShrink: 0 }}
                    />
                    <div style={{ flex: 1 }}>
                      {streamingContent ? (
                        <div className="markdown-body">
                          <MarkdownWithCitations content={streamingContent} messageId={0} />
                        </div>
                      ) : (
                        <Spin indicator={<LoadingOutlined />} />
                      )}
                      {streamingCitations.length > 0 && (
                        <CitationsList citations={streamingCitations} messageId={0} />
                      )}
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div
          style={{
            borderTop: "1px solid #f0f0f0",
            padding: "16px 24px",
            background: "#fafafa",
          }}
        >
          <div style={{ maxWidth: 800, margin: "0 auto" }}>
            <Input.TextArea
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onPressEnter={(e) => {
                if (!e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="输入您的问题，按 Enter 发送，Shift+Enter 换行..."
              autoSize={{ minRows: 1, maxRows: 5 }}
              disabled={sending}
              style={{ borderRadius: 8 }}
            />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginTop: 8,
              }}
            >
              <Text type="secondary" style={{ fontSize: 12 }}>
                回答基于知识库内容生成，请核实重要信息
              </Text>
              <Button
                type="primary"
                icon={<SendOutlined />}
                onClick={handleSend}
                loading={sending}
                disabled={!inputValue.trim()}
              >
                发送
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({
  message: msg,
  onFeedback,
}: {
  message: MessageItem;
  onFeedback: (msgId: number, feedback: string) => void;
}) {
  const isUser = msg.role === "user";

  return (
    <div style={{ marginBottom: 24 }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 12,
          flexDirection: isUser ? "row-reverse" : "row",
        }}
      >
        <Avatar
          icon={isUser ? <UserOutlined /> : <RobotOutlined />}
          style={{
            backgroundColor: isUser ? "#52c41a" : "#1677ff",
            flexShrink: 0,
          }}
        />
        <div
          style={{
            flex: 1,
            background: isUser ? "#e6f4ff" : "#f5f5f5",
            borderRadius: 12,
            padding: "12px 16px",
            maxWidth: "85%",
          }}
        >
          {isUser ? (
            <Text>{msg.content}</Text>
          ) : (
            <div>
              <div className="markdown-body">
                <MarkdownWithCitations content={msg.content} messageId={msg.id} />
              </div>
              {msg.citations && msg.citations.length > 0 && (
                <CitationsList citations={msg.citations} messageId={msg.id} />
              )}
              <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
                <Button
                  type="text"
                  size="small"
                  icon={
                    <LikeOutlined
                      style={{
                        color: msg.feedback === "like" ? "#1677ff" : undefined,
                      }}
                    />
                  }
                  onClick={() => onFeedback(msg.id, "like")}
                />
                <Button
                  type="text"
                  size="small"
                  icon={
                    <DislikeOutlined
                      style={{
                        color: msg.feedback === "dislike" ? "#ff4d4f" : undefined,
                      }}
                    />
                  }
                  onClick={() => onFeedback(msg.id, "dislike")}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CitationsList({ citations, messageId }: { citations: Citation[]; messageId: number }) {
  const [expanded, setExpanded] = useState(false);
  const [expandedItems, setExpandedItems] = useState<Record<number, boolean>>({});

  const toggleItem = (idx: number) => {
    setExpandedItems((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div
      style={{
        marginTop: 12,
        borderRadius: 8,
        border: "1px solid #f0f0f0",
        overflow: "hidden",
      }}
    >
      {/* Summary row — always visible, click to expand/collapse */}
      <div
        onClick={() => setExpanded(!expanded)}
        style={{
          padding: "8px 12px",
          background: "#fafafa",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: 8,
          userSelect: "none",
        }}
      >
        <FileTextOutlined style={{ color: "#1677ff" }} />
        <Text strong style={{ fontSize: 13 }}>
          参考资料 ({citations.length})
        </Text>
        <Text type="secondary" style={{ fontSize: 12, flex: 1 }} ellipsis>
          {citations.map((c, i) => `[${i + 1}] ${c.doc_name}${c.page != null ? `(第${c.page}页)` : ""}`).join("  ")}
        </Text>
        <Text type="secondary" style={{ fontSize: 11 }}>
          {expanded ? "收起 ▲" : "展开 ▼"}
        </Text>
      </div>

      {/* Expanded detail list */}
      {expanded && (
        <div style={{ padding: "8px 12px 12px" }}>
          {citations.map((c, i) => {
            const isLong = c.chunk_text.length > 200;
            const showFull = expandedItems[i] || false;
            return (
              <div
                key={i}
                id={`citation-${messageId}-${i + 1}`}
                style={{
                  marginTop: i > 0 ? 8 : 0,
                  padding: "8px 12px",
                  background: "#fff",
                  borderRadius: 6,
                  borderLeft: "3px solid #1677ff",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <Tag color="blue">[{i + 1}] {c.doc_name}</Tag>
                  {c.page != null && <Text type="secondary" style={{ fontSize: 12 }}>第{c.page}页</Text>}
                </div>
                <Text style={{ fontSize: 13, color: "#555" }}>
                  {isLong && !showFull ? c.chunk_text.slice(0, 200) + "..." : c.chunk_text}
                </Text>
                {isLong && (
                  <Button type="link" size="small" onClick={() => toggleItem(i)} style={{ padding: 0, marginTop: 4 }}>
                    {showFull ? "收起" : "展开全文"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Custom ReactMarkdown component to make citation markers [1], [2] clickable
function MarkdownWithCitations({ content, messageId }: { content: string; messageId: number }) {
  return (
    <ReactMarkdown
      components={{
        a: ({ href, children, ...props }: any) => {
          const citationMatch = href?.match(/^#citation-(\d+)-(\d+)$/);
          if (citationMatch) {
            const msgId = citationMatch[1];
            const num = citationMatch[2];
            const anchorId = `citation-${msgId}-${num}`;
            return (
              <a
                href={`#${anchorId}`}
                onClick={(e) => {
                  e.preventDefault();
                  const el = document.getElementById(anchorId);
                  if (el) {
                    // First scroll the citation into view
                    el.scrollIntoView({ behavior: "smooth", block: "center" });
                    // Highlight it briefly
                    el.style.background = "#fff7e6";
                    setTimeout(() => { el.style.background = "#fff"; }, 2000);
                    // Auto-expand the parent citations panel if collapsed
                    const panel = el.closest("div");
                    if (panel) {
                      const parentPanel = panel.parentElement;
                      if (parentPanel) {
                        const summaryRow = parentPanel.querySelector("[style*=\"cursor: pointer\"]");
                        if (summaryRow) {
                          (summaryRow as HTMLElement).click();
                        }
                      }
                    }
                  }
                }}
                style={{
                  color: "#1677ff",
                  fontWeight: 600,
                  textDecoration: "none",
                  cursor: "pointer",
                }}
              >
                [{num}]
              </a>
            );
          }
          return <a href={href} {...props}>{children}</a>;
        },
      }}
      children={transformCitationMarkers(content, messageId)}
    />
  );
}

function transformCitationMarkers(text: string, messageId: number): string {
  return text.replace(/\[(\d+)\]/g, (_match, num) => {
    return `[${num}](#citation-${messageId}-${num})`;
  });
}

