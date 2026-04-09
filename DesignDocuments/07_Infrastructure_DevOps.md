__MCP\-CAD Platform__

Infrastructure and DevOps Specification

────────────────────────────────────────

Version: 1\.0\.0

Date: April 2025

*Classification: Confidential — Internal Use Only*

# Table of Contents

# 1\. Infrastructure Overview

The MCP\-CAD Platform infrastructure is fully defined as code using Terraform\. Environments \(dev, staging, prod\) are identical in configuration, differing only in instance sizes and replica counts\. All infrastructure runs on Kubernetes for portability across cloud providers and self\-hosted deployments\.

## 1\.1 Kubernetes Services

__Service__

__Replicas \(prod\)__

__CPU Request__

__Memory Request__

__Autoscaling__

mcp\-server

3

500m

512Mi

HPA: 3\-20, CPU > 60%

ai\-agent\-loop

3

500m

1Gi

HPA: 3\-10, CPU > 70%

geometry\-kernel

2

2000m

4Gi

VPA only \(stateful per doc\)

tessellation\-svc

3

1000m

2Gi

HPA: 3\-20, queue depth

import\-bridge

2

1000m

2Gi

HPA: 2\-10, queue depth

comprehension\-engine

2

500m

1Gi

HPA: 2\-8, queue depth

feature\-dag

2

500m

1Gi

VPA only

assembly\-engine

2

500m

1Gi

VPA only

pdm\-service

3

250m

512Mi

HPA: 3\-10, CPU > 60%

auth\-service

3

250m

256Mi

HPA: 3\-10, CPU > 60%

bom\-service

2

250m

256Mi

HPA: 2\-8

drawing\-engine

2

500m

1Gi

HPA: 2\-10, queue depth

sim\-fea \(CalculiX\)

0\-20

4000m

8Gi

KEDA: Redis queue depth

sim\-cfd \(OpenFOAM\)

0\-5

8000m

16Gi

KEDA: Redis queue depth

sim\-mesh \(Gmsh\)

2\-10

2000m

4Gi

KEDA: Redis queue depth

file\-export

2

500m

512Mi

HPA: 2\-8

eco\-workflow

2

250m

256Mi

HPA: 2\-5

storage\-service

2

250m

256Mi

HPA: 2\-8

## 1\.2 Managed Services

__Service__

__Technology__

__Cloud Option__

__Self\-hosted Option__

PostgreSQL

PostgreSQL 15

AWS RDS / GCP Cloud SQL

PostgreSQL on K8s \(Zalando operator\)

Redis

Redis 7 \(cache \+ queue\)

AWS ElastiCache / GCP Memorystore

Redis Sentinel on K8s

Object Storage

S3\-compatible

AWS S3 / GCP GCS

MinIO on K8s

Container Registry

OCI registry

AWS ECR / GCP AR

Harbor on K8s

Git / PDM

Gitea \+ Git LFS

GitHub Enterprise

Gitea on K8s

Secrets

Vault

AWS Secrets Manager

HashiCorp Vault on K8s

Ingress

NGINX Ingress Controller

AWS ALB / GCP Load Balancer

NGINX on K8s

TLS

Let's Encrypt \(cert\-manager\)

ACM \(AWS\)

cert\-manager \+ Let's Encrypt

# 2\. Networking

## 2\.1 Network Policies

- Default deny\-all ingress and egress for all pods
- Explicit allow rules per service pair — defined in Terraform\-generated NetworkPolicy resources
- Simulation workers: no egress except to object storage and Redis \(strict isolation\)
- MCP server: ingress from ingress controller only; egress to all module services
- Auth service: egress to PostgreSQL only
- External egress \(Claude API\): only ai\-agent\-loop and comprehension\-engine pods, via egress proxy

## 2\.2 Service Mesh \(Optional\)

Istio service mesh is recommended for production deployments > 50 concurrent users\. It provides: mTLS between all pods \(zero\-trust\), traffic management, circuit breaking, and enhanced observability without code changes\. Istio is optional in dev/staging\.

# 3\. Disaster Recovery

## 3\.1 Recovery Targets

__Scenario__

__RTO__

__RPO__

__Recovery Procedure__

Single pod failure

< 30s

0

Kubernetes self\-healing \(automatic\)

Node failure

< 2min

0

Pod rescheduling to healthy nodes \(automatic\)

PostgreSQL primary failure

< 5min

< 30s

Automatic failover to standby \(Patroni\)

Full availability zone failure

< 15min

< 1min

AZ failover \(multi\-AZ deployment\)

Full region failure

< 4hr

< 1hr

Manual failover to DR region

Accidental data deletion

< 1hr

< 24hr

Restore from daily backup \(S3 \+ RDS snapshot\)

Ransomware / data corruption

< 4hr

< 24hr

Restore from immutable backup \(S3 Object Lock\)

## 3\.2 Backup Schedule

__Data__

__Frequency__

__Retention__

__Storage__

PostgreSQL full backup

Daily at 02:00 UTC

30 days

S3 \(encrypted, versioned\)

PostgreSQL WAL

Continuous streaming

7 days

S3 \(S3 Object Lock enabled\)

Git LFS \(PDM files\)

Continuous \(Git push\)

Permanent

Gitea \+ S3 mirror

Object storage \(sim results\)

No backup \(reproducible\)

Configurable TTL

S3 lifecycle rules

Application config / secrets

On change

90 days

Vault \+ S3

Container images

Every build

90 days

ECR lifecycle policy

# 4\. Environment Configuration

## 4\.1 Environment Differences

__Config__

__Dev__

__Staging__

__Production__

PostgreSQL

Local docker \(1 pod\)

Single RDS instance

RDS Multi\-AZ \+ 1 read replica

Redis

Local docker

Single ElastiCache

Redis Sentinel \(3 nodes\)

Simulation workers

1 replica each

2 replicas each

KEDA autoscale 0\-20

MCP server replicas

1

2

3\-20 \(HPA\)

TLS

Self\-signed

Let's Encrypt staging

Let's Encrypt production

Feature flags

All enabled

Mirrors prod flags

Controlled rollout

Claude API key

Dev key \(rate limited\)

Staging key

Production key

Log level

DEBUG

INFO

WARN

Tracing

100% sample rate

10% sample rate

1% sample rate \(\+ adaptive\)

# 5\. Security Operations

## 5\.1 Secret Rotation Schedule

__Secret__

__Rotation Frequency__

__Method__

JWT signing key \(RS256\)

30 days

Automated via Vault \+ cert\-manager

Database credentials

90 days

Vault dynamic secrets

Claude API key

180 days

Manual \+ Vault update

Git LFS access token

90 days

Automated via Gitea API

S3 access keys

90 days

Vault AWS secrets engine

Service\-to\-service tokens

24 hours

Vault PKI \+ cert\-manager \(automatic\)

## 5\.2 Vulnerability Management

- Trivy scans all container images on every CI build — critical CVEs block deployment
- Dependabot auto\-PRs for all npm, pip, Swift, and Go dependency updates
- Semgrep static analysis on every PR — custom rules for MCP safety patterns
- Penetration testing: annual third\-party pentest \+ quarterly internal red team
- CVE response SLA: Critical < 24hr, High < 7 days, Medium < 30 days

