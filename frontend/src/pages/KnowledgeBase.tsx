import React, { useEffect, useState, useCallback } from "react";
import {
  Table, Button, Tag, Space, message, Popconfirm, Card, Typography,
  Input, DatePicker, Row, Col, Modal, Form, Tooltip,
} from "antd";
import {
  DeleteOutlined, FileTextOutlined, ReloadOutlined, SearchOutlined,
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import { knowledgeAPI, DocumentItem, KnowledgeStats } from "../api/knowledge";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

// Collapsible text cell: truncates with ellipsis, click to expand
function CollapseCell({ text, maxLen = 20 }: { text: string; maxLen?: number }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > maxLen;

  return (
    <Tooltip title={isLong ? text : undefined}>
      <span
        onClick={() => isLong && setExpanded(!expanded)}
        style={{
          cursor: isLong ? "pointer" : "default",
          wordBreak: "break-all",
          ...(isLong && !expanded ? {
            display: "-webkit-box",
            WebkitLineClamp: 1,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          } : {}),
        }}
      >
        {isLong && !expanded ? text.slice(0, maxLen) + "..." : text}
        {isLong && (
          <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>
            {expanded ? " ▲" : " ▼"}
          </Text>
        )}
      </span>
    </Tooltip>
  );
}

export default function KnowledgeBase() {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  // Search filters
  const [keyword, setKeyword] = useState("");
  const [uploader, setUploader] = useState("");
  const [dateRange, setDateRange] = useState<[string, string] | null>(null);
  const [editingDoc, setEditingDoc] = useState<DocumentItem | null>(null);
  const [editCategory, setEditCategory] = useState("");
  const [editModal, setEditModal] = useState(false);

  const pageSize = 20;

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { page, page_size: pageSize };
      if (keyword.trim()) params.keyword = keyword.trim();
      if (uploader.trim()) params.uploader = uploader.trim();
      if (dateRange && dateRange[0]) params.date_from = dateRange[0];
      if (dateRange && dateRange[1]) params.date_to = dateRange[1];

      const res = await knowledgeAPI.getDocuments(params);
      setDocs(res.data.documents);
      setTotal(res.data.total);
    } catch {
      message.error("加载文档列表失败");
    } finally {
      setLoading(false);
    }
  }, [page, keyword, uploader, dateRange]);

  useEffect(() => { loadDocs(); }, [loadDocs]);

  const handleDelete = async (id: number) => {
    try {
      await knowledgeAPI.deleteDocument(id);
      message.success("文档已删除");
      loadDocs();
    } catch { message.error("删除失败"); }
  };

  const handleEdit = async () => {
    if (!editingDoc) return;
    try {
      await knowledgeAPI.updateDocument(editingDoc.id, editCategory);
      message.success("更新成功");
      setEditModal(false);
      loadDocs();
    } catch { message.error("更新失败"); }
  };

  const handleSearch = () => {
    setPage(1);
    loadDocs();
  };

  const handleReset = () => {
    setKeyword("");
    setUploader("");
    setDateRange(null);
    setPage(1);
  };

  const statusTag = (status: string) => {
    const config: Record<string, { color: string; text: string }> = {
      processing: { color: "processing", text: "处理中" },
      done: { color: "success", text: "已完成" },
      error: { color: "error", text: "失败" },
    };
    const c = config[status] || { color: "default", text: status };
    return <Tag color={c.color}>{c.text}</Tag>;
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const columns: ColumnsType<DocumentItem> = [
    {
      title: "文件名", dataIndex: "filename", key: "filename", width: 220,
      render: (text: string) => <Space><FileTextOutlined /><CollapseCell text={text} maxLen={30} /></Space>,
    },
    { title: "类型", dataIndex: "file_type", key: "file_type", width: 70, render: (t: string) => <Tag>{t.toUpperCase()}</Tag> },
    { title: "大小", dataIndex: "file_size", key: "file_size", width: 90, render: (s: number) => formatBytes(s) },
    { title: "分类", dataIndex: "category", key: "category", width: 100,
      render: (cat: string | null) => cat ? <Tag color="purple">{cat}</Tag> : <Tag>未分类</Tag>,
    },
    { title: "分块", dataIndex: "chunk_count", key: "chunk_count", width: 60 },
    { title: "上传者", dataIndex: "uploader_name", key: "uploader_name", width: 130,
      render: (name: string, record: DocumentItem) =>
        <CollapseCell text={name || `用户#${record.uploaded_by}`} maxLen={10} />,
    },
    { title: "状态", dataIndex: "status", key: "status", width: 90, render: (s: string) => statusTag(s) },
    { title: "上传时间", dataIndex: "created_at", key: "created_at", width: 160,
      render: (t: string) => new Date(t).toLocaleString("zh-CN"),
    },
    {
      title: "操作", key: "actions", width: 120,
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => {
            setEditingDoc(record); setEditCategory(record.category || ""); setEditModal(true);
          }}>编辑</Button>
          <Popconfirm title="确定删除？将同时删除向量数据" onConfirm={() => handleDelete(record.id)} okText="删除" cancelText="取消">
            <Button type="link" size="small" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 24, height: "100%", overflow: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>知识库管理</Title>
        <Button icon={<ReloadOutlined />} onClick={loadDocs}>刷新</Button>
      </div>

      {/* Search filters */}
      <Card size="small" style={{ marginBottom: 16 }}>
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={6}>
            <Input placeholder="文件名搜索" prefix={<SearchOutlined />} value={keyword}
              onChange={(e) => setKeyword(e.target.value)} allowClear />
          </Col>
          <Col xs={24} sm={5}>
            <Input placeholder="上传者昵称" prefix={<SearchOutlined />} value={uploader}
              onChange={(e) => setUploader(e.target.value)} allowClear />
          </Col>
          <Col xs={24} sm={7}>
            <RangePicker
              style={{ width: "100%" }}
              onChange={(_, dateStrings) => {
                if (dateStrings[0] && dateStrings[1]) {
                  setDateRange([dateStrings[0], dateStrings[1]]);
                } else {
                  setDateRange(null);
                }
              }}
              placeholder={["起始日期", "截止日期"]}
            />
          </Col>
          <Col xs={24} sm={6}>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>搜索</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </Card>

      {/* Document Table */}
      <Card>
        <Table columns={columns} dataSource={docs} rowKey="id" loading={loading}
          pagination={{
            current: page, pageSize, total, onChange: setPage,
            showSizeChanger: false, showTotal: (t) => `共 ${t} 个文档`,
          }}
          scroll={{ x: 1000 }} />
      </Card>

      {/* Edit Modal */}
      <Modal title="编辑文档分类" open={editModal} onOk={handleEdit}
        onCancel={() => { setEditModal(false); setEditingDoc(null); }} okText="保存" cancelText="取消">
        <Form layout="vertical">
          <Form.Item label="文件名"><Input value={editingDoc?.filename} disabled /></Form.Item>
          <Form.Item label="商品分类">
            <Input placeholder="输入商品分类标签" value={editCategory}
              onChange={(e) => setEditCategory(e.target.value)} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
