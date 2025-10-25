import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { EnvironmentConfig } from '../../config/environment';
import { VpcConstruct } from '../constructs/vpc-construct';
import { EksConstruct } from '../constructs/eks-construct';
import { BastionConstruct } from '../constructs/bastion-construct';
import { S3Construct } from '../constructs/s3-construct';
import { CloudFrontConstruct } from '../constructs/cloudfront-construct';
import { Route53Construct } from '../constructs/route53-construct';
import { RdsConstruct } from '../constructs/rds-construct';

export interface InfrastructureStackProps extends cdk.StackProps {
  config: EnvironmentConfig;
}

export class InfrastructureStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: InfrastructureStackProps) {
    super(scope, id, props);

    const { config } = props;

    // Apply tags to all resources in the stack
    Object.entries(config.tags).forEach(([key, value]) => {
      cdk.Tags.of(this).add(key, value);
    });

    // 1. Create VPC
    const vpcConstruct = new VpcConstruct(this, 'Vpc', {
      vpcCidr: config.vpcCidr,
      clusterName: config.clusterName,
      singleNatGateway: config.singleNatGateway,
      environment: config.environment,
    });

    // 2. Create EKS Cluster
    const eksConstruct = new EksConstruct(this, 'Eks', {
      vpc: vpcConstruct.vpc,
      vpcCidr: config.vpcCidr,
      clusterName: config.clusterName,
      kubernetesVersion: config.kubernetesVersion,
      nodeInstanceTypes: config.nodeInstanceTypes,
      nodeCapacityType: config.nodeCapacityType,
      nodeDesiredSize: config.nodeDesiredSize,
      nodeMinSize: config.nodeMinSize,
      nodeMaxSize: config.nodeMaxSize,
      endpointPublicAccess: config.endpointPublicAccess,
      logRetentionDays: config.logRetentionDays,
      environment: config.environment,
    });

    // 3. Create Bastion Host
    const bastionConstruct = new BastionConstruct(this, 'Bastion', {
      vpc: vpcConstruct.vpc,
      instanceType: config.bastionInstanceType,
      allowedCidrs: config.bastionAllowedCidrs,
      keyName: config.bastionKeyName,
      environment: config.environment,
    });

    // Allow bastion to access EKS cluster
    eksConstruct.cluster.clusterSecurityGroup.addIngressRule(
      bastionConstruct.securityGroup,
      cdk.aws_ec2.Port.tcp(443),
      'Allow bastion to access EKS API'
    );

    // 4. Create S3 Buckets
    const s3Construct = new S3Construct(this, 'S3', {
      staticBucketName: config.staticBucketName,
      userBucketName: config.userBucketName,
      enableVersioning: config.enableVersioning,
      enableLifecycleRules: config.enableLifecycleRules,
      environment: config.environment,
      domainName: config.domainName,
    });

    // 5. Create CloudFront Distribution
    const cloudfrontConstruct = new CloudFrontConstruct(this, 'CloudFront', {
      staticBucket: s3Construct.staticBucket,
      cloudfrontOai: s3Construct.cloudfrontOai,
      priceClass: config.cloudfrontPriceClass,
      domainName: config.domainName,
      environment: config.environment,
      costCenter: config.costCenter,
    });

    // 6. Create RDS Database
    const rdsConstruct = new RdsConstruct(this, 'Rds', {
      vpc: vpcConstruct.vpc,
      instanceClass: config.rdsInstanceClass,
      allocatedStorage: config.rdsAllocatedStorage,
      maxAllocatedStorage: config.rdsMaxAllocatedStorage,
      databaseName: config.rdsDatabaseName,
      masterUsername: config.rdsMasterUsername,
      environment: config.environment,
    });

    // 7. Create Route53 DNS Records
    const route53Construct = new Route53Construct(this, 'Route53', {
      domainName: config.domainName,
      createHostedZone: config.createHostedZone,
      hostedZoneId: config.hostedZoneId,
      cloudfrontDistribution: cloudfrontConstruct.distribution,
      bastionPublicIp: bastionConstruct.elasticIp.ref,
      environment: config.environment,
    });

    // Stack outputs
    new cdk.CfnOutput(this, 'StackEnvironment', {
      value: config.environment,
      description: 'Stack Environment',
    });

    new cdk.CfnOutput(this, 'StackRegion', {
      value: this.region,
      description: 'Stack Region',
    });
  }
}
