import React, { useEffect, useState, useCallback } from "react";
import {
  Card, Descriptions, Button, Modal, Form, Input, message, Divider, Typography,
  Upload, Table, Tag, Popconfirm, Space,
} from "antd";
import {
  UserOutlined, KeyOutlined, UploadOutlined, InboxOutlined,
  EditOutlined, DeleteOutlined, FileTextOutlined, ReloadOutlined,
} from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { authAPI } from "../api/auth";
import { knowledgeAPI, DocumentItem } from "../api/knowledge";
import client from "../api/client";

const { Title, Text } = Typography;
const { Dragger } = Upload;

export default function Profile() {
  const { user, fetchUser } = useAuthStore();
  const [passwordModal, setPasswordModal] = useState(false);
  const [nicknameModal, setNicknameModal] = useState(false);
  const [uploadModal, setUploadModal] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadCategory, setUploadCategory] = useState("");
  const [uploading, setUploading] = useState(false);
  const [passwordForm] = Form.useForm();
  const [nicknameForm] = Form.useForm();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);

  const loadDocs = useCallback(async () => {
    setDocsLoading(true);
    try {
      const res = await knowledgeAPI.getDocuments({ page_size: 100 });
      setDocs(res.data.documents);
    } catch { /* ignore */ }
    finally { setDocsLoading(false); }
  }, []);

  useEffect(() => { loadDocs(); }, [loadDocs]);

  const handleChangePassword = async () => {
    try {
      const values = await passwordForm.validateFields();
      await authAPI.changePassword({ old_password: values.old_password, new_password: values.new_password });
      message.success("密码修改成功");
      setPasswordModal(false);
      passwordForm.resetFields();
    } catch (error: any) {
      if (error.response) message.error(error.response.data?.detail || "修改失败");
    }
  };

  const handleUpdateNickname = async () => {
    try {
      const values = await nicknameForm.validateFields();
      await client.put("/api/users/me/profile", { nickname: values.nickname });
      message.success("昵称更新成功");
      setNicknameModal(false);
      fetchUser(); // Refresh user info
    } catch (error: any) {
      if (error.response) message.error(error.response.data?.detail || "更新失败");
    }
  };

  const handleUpload = async () => {
    if (!uploadFile) { message.warning("请选择文件"); return; }
    setUploading(true);
    try {
      await knowledgeAPI.upload(uploadFile, uploadCategory || undefined);
      message.success("上传成功，正在处理中...");
      setUploadModal(false);
      setUploadFile(null);
      setUploadCategory("");
      loadDocs();
    } catch (error: any) {
      message.error(error.response?.data?.detail || "上传失败");
    } finally { setUploading(false); }
  };

  const handleDelete = async (id: number) => {
    try {
      await client.delete(`/api/knowledge/my/documents/${id}`);
      message.success("已删除");
      loadDocs();
    } catch { message.error("删除失败"); }
  };

  const docColumns = [
    { title: "文件名", dataIndex: "filename", key: "filename", ellipsis: true,
      render: (t: string) => <Space><FileTextOutlined /><Text>{t}</Text></Space> },
    { title: "类型", dataIndex: "file_type", key: "type", width: 70, render: (t: string) => <Tag>{t.toUpperCase()}</Tag> },
    { title: "分类", dataIndex: "category", key: "cat", width: 100, render: (c: string|null) => c ? <Tag color="purple">{c}</Tag> : <Tag>未分类</Tag> },
    { title: "状态", dataIndex: "status", key: "status", width: 80,
      render: (s: string) => {
        const m: Record<string,{color:string;text:string}> = { done:{color:"success",text:"已完成"}, processing:{color:"processing",text:"处理中"}, error:{color:"error",text:"失败"} };
        const cfg = m[s] || {color:"default",text:s};
        return <Tag color={cfg.color}>{cfg.text}</Tag>;
      }
    },
    { title: "分块", dataIndex: "chunk_count", key: "chunks", width: 60 },
    { title: "上传时间", dataIndex: "created_at", key: "time", width: 150, render: (t: string) => new Date(t).toLocaleString("zh-CN") },
    { title: "操作", key: "act", width: 60,
      render: (_: any, r: DocumentItem) => (
        <Popconfirm title="确定删除？" onConfirm={() => handleDelete(r.id)} okText="删除" cancelText="取消">
          <Button type="link" danger size="small" icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: "0 auto" }}>
      <Title level={4}>个人中心</Title>

      <Card style={{ marginBottom: 24 }}>
        <Descriptions title="基本信息" column={2}>
          <Descriptions.Item label="用户名">{user?.username}</Descriptions.Item>
          <Descriptions.Item label="昵称">
            <Space>
              <Text>{user?.nickname || user?.username}</Text>
              <Button type="link" size="small" icon={<EditOutlined />} onClick={() => {
                nicknameForm.setFieldsValue({ nickname: user?.nickname || user?.username });
                setNicknameModal(true);
              }}>修改</Button>
            </Space>
          </Descriptions.Item>
          <Descriptions.Item label="角色">{user?.role === "admin" ? "管理员" : "普通用户"}</Descriptions.Item>
          <Descriptions.Item label="注册时间">
            {user?.created_at ? new Date(user.created_at).toLocaleString("zh-CN") : "-"}
          </Descriptions.Item>
        </Descriptions>
        <Divider />
        <Space>
          <Button icon={<KeyOutlined />} onClick={() => setPasswordModal(true)}>修改密码</Button>
        </Space>
      </Card>

      <Card
        title="我的知识库文档"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={loadDocs}>刷新</Button>
            <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadModal(true)}>上传文档</Button>
          </Space>
        }
      >
        <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
          你上传的文档仅自己可见和检索。管理员也无法在你的问答中参考你上传的文件。
        </Text>
        <Table columns={docColumns} dataSource={docs} rowKey="id" loading={docsLoading}
          pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 个文档` }} size="small" />
      </Card>

      {/* Change Password Modal */}
      <Modal title="修改密码" open={passwordModal} onOk={handleChangePassword}
        onCancel={() => { setPasswordModal(false); passwordForm.resetFields(); }} okText="确认修改">
        <Form form={passwordForm} layout="vertical">
          <Form.Item name="old_password" label="旧密码" rules={[{ required: true }]}><Input.Password /></Form.Item>
          <Form.Item name="new_password" label="新密码" rules={[{ required: true, min: 6 }]}><Input.Password /></Form.Item>
          <Form.Item name="confirm_password" label="确认新密码" dependencies={["new_password"]}
            rules={[{ required: true }, ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue("new_password") === value) return Promise.resolve();
                return Promise.reject(new Error("两次输入的密码不一致"));
              },
            })]}><Input.Password /></Form.Item>
        </Form>
      </Modal>

      {/* Nickname Modal */}
      <Modal title="修改昵称" open={nicknameModal} onOk={handleUpdateNickname}
        onCancel={() => { setNicknameModal(false); nicknameForm.resetFields(); }} okText="保存">
        <Form form={nicknameForm} layout="vertical">
          <Form.Item name="nickname" label="昵称" rules={[{ required: true, min: 1, max: 50 }]}>
            <Input placeholder="输入你的显示昵称" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Upload Modal */}
      <Modal title="上传文档到我的知识库" open={uploadModal} onOk={handleUpload}
        onCancel={() => { setUploadModal(false); setUploadFile(null); setUploadCategory(""); }}
        confirmLoading={uploading} okText="上传">
        <Form layout="vertical">
          <Form.Item label="选择文件">
            <Dragger multiple={false} beforeUpload={(file) => { setUploadFile(file); return false; }}
              onRemove={() => setUploadFile(null)} fileList={uploadFile ? [uploadFile as any] : []}
              accept=".pdf,.txt,.md,.csv,.docx">
              <p className="ant-upload-drag-icon"><InboxOutlined /></p>
              <p className="ant-upload-text">点击或拖拽文件上传</p>
              <p className="ant-upload-hint">支持 PDF、TXT、Markdown、CSV、Word</p>
            </Dragger>
          </Form.Item>
          <Form.Item label="商品分类（可选）">
            <Input placeholder="如：手机、电脑..." value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
