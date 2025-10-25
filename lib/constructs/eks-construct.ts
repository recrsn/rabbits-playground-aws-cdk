import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as eks from 'aws-cdk-lib/aws-eks';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';

export interface EksConstructProps {
  vpc: ec2.IVpc;
  vpcCidr: string;
  clusterName: string;
  kubernetesVersion: string;
  nodeInstanceTypes: string[];
  nodeCapacityType: 'SPOT' | 'ON_DEMAND';
  nodeDesiredSize: number;
  nodeMinSize: number;
  nodeMaxSize: number;
  endpointPublicAccess: boolean;
  logRetentionDays: number;
  environment: string;
}

export class EksConstruct extends Construct {
  public readonly cluster: eks.Cluster;
  public readonly nodeGroup: eks.Nodegroup;
  public readonly nodeSecurityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: EksConstructProps) {
    super(scope, id);

    // Create node security group
    this.nodeSecurityGroup = new ec2.SecurityGroup(this, 'NodeSecurityGroup', {
      vpc: props.vpc,
      description: 'Security group for EKS nodes',
      allowAllOutbound: true,
    });

    // Add Kubelet API ingress
    this.nodeSecurityGroup.addIngressRule(
      ec2.Peer.ipv4(props.vpcCidr),
      ec2.Port.tcp(10251),
      'Kubelet API'
    );

    // Add SSH access ingress
    this.nodeSecurityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(22),
      'SSH access'
    );

    // Add NodePort services ingress
    this.nodeSecurityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcpRange(30000, 32767),
      'NodePort services'
    );

    cdk.Tags.of(this.nodeSecurityGroup).add('Name', `${props.clusterName}-node-sg`);

    // Create CloudWatch log group
    const logGroup = new logs.LogGroup(this, 'ClusterLogGroup', {
      logGroupName: `/aws/eks/${props.clusterName}/cluster`,
      retention: props.logRetentionDays as logs.RetentionDays,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Create EKS Cluster
    this.cluster = new eks.Cluster(this, 'Cluster', {
      clusterName: props.clusterName,
      version: eks.KubernetesVersion.of(props.kubernetesVersion),
      vpc: props.vpc,
      vpcSubnets: [{ subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS }],
      defaultCapacity: 0, // We'll add managed node group separately
      endpointAccess: props.endpointPublicAccess
        ? eks.EndpointAccess.PUBLIC_AND_PRIVATE
        : eks.EndpointAccess.PRIVATE,
      clusterLogging: [
        eks.ClusterLoggingTypes.API,
        eks.ClusterLoggingTypes.AUDIT,
        eks.ClusterLoggingTypes.AUTHENTICATOR,
        eks.ClusterLoggingTypes.CONTROLLER_MANAGER,
        eks.ClusterLoggingTypes.SCHEDULER,
      ],
    });

    // Create IAM role for node group
    const nodeRole = new iam.Role(this, 'NodeGroupRole', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonEKSWorkerNodePolicy'),
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonEKS_CNI_Policy'),
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonEC2ContainerRegistryReadOnly'),
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMManagedInstanceCore'),
      ],
    });

    // Create managed node group with ARM64 (Graviton) instances
    this.nodeGroup = this.cluster.addNodegroupCapacity('NodeGroup', {
      nodegroupName: `${props.clusterName}-ng`,
      instanceTypes: props.nodeInstanceTypes.map(t => new ec2.InstanceType(t)),
      capacityType: props.nodeCapacityType === 'SPOT'
        ? eks.CapacityType.SPOT
        : eks.CapacityType.ON_DEMAND,
      desiredSize: props.nodeDesiredSize,
      minSize: props.nodeMinSize,
      maxSize: props.nodeMaxSize,
      subnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      nodeRole: nodeRole,
      amiType: eks.NodegroupAmiType.AL2_ARM_64,
      diskSize: 20,
      tags: {
        'Name': `${props.clusterName}-node`,
        'k8s.io/cluster-autoscaler/enabled': 'true',
        [`k8s.io/cluster-autoscaler/${props.clusterName}`]: 'owned',
      },
    });

    // Install EKS addons
    new eks.CfnAddon(this, 'VpcCniAddon', {
      clusterName: this.cluster.clusterName,
      addonName: 'vpc-cni',
      resolveConflicts: 'OVERWRITE',
    });

    new eks.CfnAddon(this, 'CoreDnsAddon', {
      clusterName: this.cluster.clusterName,
      addonName: 'coredns',
      resolveConflicts: 'OVERWRITE',
    });

    new eks.CfnAddon(this, 'KubeProxyAddon', {
      clusterName: this.cluster.clusterName,
      addonName: 'kube-proxy',
      resolveConflicts: 'OVERWRITE',
    });

    // Outputs
    new cdk.CfnOutput(this, 'ClusterId', {
      value: this.cluster.clusterName,
      description: 'EKS Cluster Name',
      exportName: `${props.environment}-ClusterName`,
    });

    new cdk.CfnOutput(this, 'ClusterArn', {
      value: this.cluster.clusterArn,
      description: 'EKS Cluster ARN',
      exportName: `${props.environment}-ClusterArn`,
    });

    new cdk.CfnOutput(this, 'ClusterEndpoint', {
      value: this.cluster.clusterEndpoint,
      description: 'EKS Cluster Endpoint',
      exportName: `${props.environment}-ClusterEndpoint`,
    });

    new cdk.CfnOutput(this, 'ClusterSecurityGroupId', {
      value: this.cluster.clusterSecurityGroupId,
      description: 'Cluster Security Group ID',
      exportName: `${props.environment}-ClusterSecurityGroupId`,
    });

    new cdk.CfnOutput(this, 'OidcProviderArn', {
      value: this.cluster.openIdConnectProvider.openIdConnectProviderArn,
      description: 'OIDC Provider ARN',
      exportName: `${props.environment}-OidcProviderArn`,
    });

    new cdk.CfnOutput(this, 'NodeGroupId', {
      value: this.nodeGroup.nodegroupName,
      description: 'Node Group ID',
      exportName: `${props.environment}-NodeGroupId`,
    });

    // Output kubectl config command
    new cdk.CfnOutput(this, 'ConfigCommand', {
      value: `aws eks update-kubeconfig --region ${cdk.Stack.of(this).region} --name ${this.cluster.clusterName}`,
      description: 'Command to configure kubectl',
    });
  }
}
