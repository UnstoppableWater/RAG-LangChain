import React, { useEffect, useState, useRef } from "react";
import { Card, Row, Col, Statistic, Typography, Table, Tag, Progress, Spin } from "antd";
import {
  FileTextOutlined, InboxOutlined, CheckCircleOutlined,
  CloseCircleOutlined, TeamOutlined, MessageOutlined,
} from "@ant-design/icons";
import { knowledgeAPI, KnowledgeStats, DocumentItem } from "../api/knowledge";
import client from "../api/client";

const { Title } = Typography;

// Simple bar chart using pure CSS + divs (no extra chart library needed)
function BarChart({ data, title }: { data: { label: string; value: number; color?: string }[]; title: string }) {
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  return (
    <div>
      <Title level={5} style={{ marginBottom: 16 }}>{title}</Title>
      {data.length === 0 ? (
        <div style={{ textAlign: "center", color: "#999", padding: 40 }}>暂无数据</div>
      ) : (
        data.map((item, i) => (
          <div key={i} style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4, fontSize: 13 }}>
              <span>{item.label}</span>
              <span style={{ fontWeight: 600 }}>{item.value}</span>
            </div>
            <div style={{ background: "#f0f0f0", borderRadius: 4, height: 20, overflow: "hidden" }}>
              <div style={{
                width: `${(item.value / maxVal) * 100}%`,
                height: "100%",
                background: item.color || "#1677ff",
                borderRadius: 4,
                transition: "width 0.8s ease",
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                paddingRight: 8,
                fontSize: 11,
                color: "#fff",
                fontWeight: 500,
              }}>
                {item.value > maxVal * 0.3 && `${Math.round((item.value / maxVal) * 100)}%`}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState<KnowledgeStats | null>(null);
  const [recentDocs, setRecentDocs] = useState<DocumentItem[]>([]);
  const [userCount, setUserCount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsRes, docsRes, usersRes] = await Promise.all([
        knowledgeAPI.getStats(),
        knowledgeAPI.getDocuments({ page: 1, page_size: 8 }),
        client.get("/api/users", { params: { page_size: 100 } }),
      ]);
      setStats(statsRes.data);
      setRecentDocs(docsRes.data.documents);
      setUserCount(usersRes.data.total);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const doneCount = stats?.documents_by_status?.["done"] || 0;
  const processingCount = stats?.documents_by_status?.["processing"] || 0;
  const errorCount = stats?.documents_by_status?.["error"] || 0;
  const totalDocs = stats?.total_documents || 0;

  const statusData = [
    { label: "已完成", value: doneCount, color: "#52c41a" },
    { label: "处理中", value: processingCount, color: "#1677ff" },
    { label: "失败", value: errorCount, color: "#ff4d4f" },
  ];

  const categoryData = Object.entries(stats?.documents_by_category || {}).map(
    ([cat, count]) => ({ label: cat || "未分类", value: count, color: "#722ed1" })
  );

  const docColumns = [
    { title: "文件名", dataIndex: "filename", key: "fn", ellipsis: true },
    { title: "上传者", dataIndex: "uploaded_by", key: "by", width: 80, render: (uid: number) => <Tag>{uid}</Tag> },
    { title: "状态", dataIndex: "status", key: "st", width: 80,
      render: (s: string) => {
        const m: Record<string,{color:string;text:string}> = { done:{color:"success",text:"完成"}, processing:{color:"processing",text:"处理中"}, error:{color:"error",text:"失败"} };
        const c = m[s]||{color:"default",text:s};
        return <Tag color={c.color}>{c.text}</Tag>;
      },
    },
    { title: "上传时间", dataIndex: "created_at", key: "ct", width: 140, render: (t: string) => new Date(t).toLocaleDateString("zh-CN") },
  ];

  return (
    <div style={{ padding: 24, height: "100%", overflow: "auto" }}>
      <Title level={4} style={{ marginBottom: 24 }}>系统概览</Title>

      {loading ? (
        <div style={{ textAlign: "center", padding: 80 }}><Spin size="large" /></div>
      ) : (
        <>
          {/* KPI cards */}
          <Row gutter={[16, 16]}>
            <Col xs={12} sm={6}>
              <Card hoverable>
                <Statistic title="文档总数" value={totalDocs} prefix={<FileTextOutlined />} />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card hoverable>
                <Statistic title="向量分块" value={stats?.total_chunks || 0} prefix={<InboxOutlined />} />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card hoverable>
                <Statistic title="注册用户" value={userCount} prefix={<TeamOutlined />} />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card hoverable>
                <Statistic title="处理完成率"
                  value={totalDocs > 0 ? Math.round((doneCount / totalDocs) * 100) : 100}
                  suffix="%" valueStyle={{ color: "#3f8600" }}
                  prefix={<CheckCircleOutlined />} />
              </Card>
            </Col>
          </Row>

          {/* Charts row */}
          <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
            <Col xs={24} md={12}>
              <Card>
                <BarChart data={statusData} title="文档处理状态" />
              </Card>
            </Col>
            <Col xs={24} md={12}>
              <Card>
                <BarChart data={categoryData} title="商品分类分布" />
              </Card>
            </Col>
          </Row>

          {/* Recent documents table */}
          <Row style={{ marginTop: 16 }}>
            <Col span={24}>
              <Card title="最近上传的文档">
                <Table columns={docColumns} dataSource={recentDocs} rowKey="id"
                  pagination={false} size="small" />
              </Card>
            </Col>
          </Row>
        </>
      )}
    </div>
  );
}
