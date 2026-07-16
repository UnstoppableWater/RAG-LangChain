import React, { useEffect, useState, useCallback } from "react";
import { Table, Button, Popconfirm, message, Typography, Tag, Card } from "antd";
import { UserDeleteOutlined, ReloadOutlined, TeamOutlined } from "@ant-design/icons";
import client from "../api/client";

const { Title } = Typography;

interface UserItem {
  id: number;
  username: string;
  role: string;
  created_at: string;
}

export default function UserManagement() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await client.get("/api/users", { params: { page, page_size: pageSize } });
      setUsers(res.data.users);
      setTotal(res.data.total);
    } catch {
      message.error("加载用户列表失败");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const handleDelete = async (id: number) => {
    try {
      await client.delete(`/api/users/${id}`);
      message.success("用户已删除");
      loadUsers();
    } catch (error: any) {
      message.error(error.response?.data?.detail || "删除失败");
    }
  };

  const columns = [
    { title: "ID", dataIndex: "id", key: "id", width: 80 },
    { title: "用户名", dataIndex: "username", key: "username" },
    { title: "昵称", dataIndex: "nickname", key: "nickname", width: 120, render: (n: string) => n || "-" },
    {
      title: "角色", dataIndex: "role", key: "role", width: 100,
      render: (role: string) => (
        <Tag color={role === "admin" ? "red" : "blue"}>
          {role === "admin" ? "管理员" : "普通用户"}
        </Tag>
      ),
    },
    {
      title: "注册时间", dataIndex: "created_at", key: "created_at", width: 180,
      render: (t: string) => new Date(t).toLocaleString("zh-CN"),
    },
    {
      title: "操作", key: "actions", width: 100,
      render: (_: any, record: UserItem) => (
        <Popconfirm
          title="确定删除此用户？"
          description="将同时删除该用户的所有数据"
          onConfirm={() => handleDelete(record.id)}
          okText="删除"
          cancelText="取消"
        >
          <Button type="link" danger size="small" icon={<UserDeleteOutlined />}
            disabled={record.role === "admin"}>
            删除
          </Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <Title level={4} style={{ margin: 0 }}><TeamOutlined /> 用户管理</Title>
        <Button icon={<ReloadOutlined />} onClick={loadUsers}>刷新</Button>
      </div>
      <Card>
        <Table
          columns={columns}
          dataSource={users}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: setPage,
            showTotal: (t) => `共 ${t} 个用户`,
          }}
        />
      </Card>
    </div>
  );
}
