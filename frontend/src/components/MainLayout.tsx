import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Layout,
  Menu,
  Button,
  Avatar,
  Dropdown,
  Modal,
  Form,
  Input,
  message,
  theme,
} from "antd";
import {
  MessageOutlined,
  DatabaseOutlined,
  DashboardOutlined,
  UserOutlined,
  TeamOutlined,
  LogoutOutlined,
  KeyOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  BulbOutlined,
  BulbFilled,
  IdcardOutlined,
} from "@ant-design/icons";
import { useAuthStore } from "../stores/authStore";
import { authAPI } from "../api/auth";

const { Header, Sider, Content } = Layout;

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [passwordModal, setPasswordModal] = useState(false);
  const [passwordForm] = Form.useForm();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin, logout } = useAuthStore();

  const menuItems = [
    ...(isAdmin
      ? [{
          key: "/dashboard",
          icon: <DashboardOutlined />,
          label: "系统概览",
        }]
      : []),
    {
      key: "/chat",
      icon: <MessageOutlined />,
      label: "知识库问答",
    },
    {
      key: "/profile",
      icon: <IdcardOutlined />,
      label: "个人中心",
    },
    ...(isAdmin
      ? [
          {
            key: "/knowledge",
            icon: <DatabaseOutlined />,
            label: "知识库管理",
          },
          {
            key: "/users",
            icon: <TeamOutlined />,
            label: "用户管理",
          },
        ]
      : []),
  ];

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleChangePassword = async () => {
    try {
      const values = await passwordForm.validateFields();
      await authAPI.changePassword({
        old_password: values.old_password,
        new_password: values.new_password,
      });
      message.success("密码修改成功");
      setPasswordModal(false);
      passwordForm.resetFields();
    } catch (error: any) {
      if (error.response) {
        message.error(error.response.data?.detail || "修改失败");
      }
    }
  };

  const userMenuItems = [
    {
      key: "info",
      label: `用户: ${user?.username} (${isAdmin ? "管理员" : "普通用户"})`,
      disabled: true,
    },
    { key: "password", icon: <KeyOutlined />, label: "修改密码" },
    { type: "divider" as const },
    { key: "logout", icon: <LogoutOutlined />, label: "退出登录", danger: true },
  ];

  const onUserMenuClick = ({ key }: { key: string }) => {
    if (key === "logout") handleLogout();
    if (key === "password") setPasswordModal(true);
  };

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        theme={darkMode ? "dark" : "light"}
        style={{ borderRight: "1px solid #f0f0f0" }}
      >
        <div
          style={{
            height: 64,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: "bold",
            fontSize: collapsed ? 14 : 18,
            color: "#1677ff",
            borderBottom: "1px solid #f0f0f0",
          }}
        >
          {collapsed ? "RAG" : "RAG 知识库问答"}
        </div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderInlineEnd: "none" }}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            padding: "0 24px",
            background: darkMode ? "#141414" : "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid #f0f0f0",
          }}
        >
          <Button
            type="text"
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed(!collapsed)}
          />
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <Button
              type="text"
              icon={darkMode ? <BulbFilled /> : <BulbOutlined />}
              onClick={() => setDarkMode(!darkMode)}
            />
            <Dropdown
              menu={{ items: userMenuItems, onClick: onUserMenuClick }}
              placement="bottomRight"
            >
              <Avatar
                style={{ cursor: "pointer", backgroundColor: "#1677ff" }}
                icon={<UserOutlined />}
              />
            </Dropdown>
          </div>
        </Header>
        <Content
          style={{
            margin: 0,
            padding: 0,
            background: darkMode ? "#141414" : "#f5f5f5",
            height: "calc(100vh - 64px)",
            overflow: "auto",
          }}
        >
          {children}
        </Content>
      </Layout>

      <Modal
        title="修改密码"
        open={passwordModal}
        onOk={handleChangePassword}
        onCancel={() => {
          setPasswordModal(false);
          passwordForm.resetFields();
        }}
        okText="确认修改"
        cancelText="取消"
      >
        <Form form={passwordForm} layout="vertical">
          <Form.Item
            name="old_password"
            label="旧密码"
            rules={[{ required: true, message: "请输入旧密码" }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="new_password"
            label="新密码"
            rules={[
              { required: true, message: "请输入新密码" },
              { min: 6, message: "密码至少6位" },
            ]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="confirm_password"
            label="确认新密码"
            dependencies={["new_password"]}
            rules={[
              { required: true, message: "请确认新密码" },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue("new_password") === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error("两次输入的密码不一致"));
                },
              }),
            ]}
          >
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
