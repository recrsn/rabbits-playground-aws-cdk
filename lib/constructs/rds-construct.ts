import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import { Construct } from 'constructs';

export interface RdsConstructProps {
  vpc: ec2.IVpc;
  instanceClass: string;
  allocatedStorage: number;
  maxAllocatedStorage: number;
  databaseName: string;
  masterUsername: string;
  environment: string;
}

export class RdsConstruct extends Construct {
  public readonly dbInstance: rds.DatabaseInstance;
  public readonly securityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: RdsConstructProps) {
    super(scope, id);

    // Create security group for RDS
    this.securityGroup = new ec2.SecurityGroup(this, 'RdsSecurityGroup', {
      vpc: props.vpc,
      description: 'Security group for RDS',
      allowAllOutbound: true,
    });

    // Add PostgreSQL ingress from anywhere (0.0.0.0/0)
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(5432),
      'PostgreSQL from anywhere'
    );

    // Create DB subnet group
    const subnetGroup = new rds.SubnetGroup(this, 'DbSubnetGroup', {
      vpc: props.vpc,
      description: `${props.environment} DB subnet group`,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      subnetGroupName: `${props.environment}-db-subnet-group`,
    });

    // Create PostgreSQL RDS instance
    this.dbInstance = new rds.DatabaseInstance(this, 'PostgresInstance', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_14_7,
      }),
      instanceType: new ec2.InstanceType(props.instanceClass),
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [this.securityGroup],
      subnetGroup: subnetGroup,

      // Database configuration
      databaseName: props.databaseName,
      credentials: rds.Credentials.fromPassword(
        props.masterUsername,
        cdk.SecretValue.unsafePlainText('admin123') // WARNING: Hardcoded password from patch
      ),

      // Storage configuration
      allocatedStorage: props.allocatedStorage,
      maxAllocatedStorage: props.maxAllocatedStorage,
      storageType: rds.StorageType.GP3,
      storageEncrypted: false, // As per patch

      // Access configuration
      publiclyAccessible: true, // As per patch

      // Backup configuration
      backupRetention: cdk.Duration.days(0), // No backups as per patch
      deleteAutomatedBackups: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      deletionProtection: false,

      // Monitoring
      enablePerformanceInsights: false,
      cloudwatchLogsExports: [],

      instanceIdentifier: `${props.environment}-postgres`,
    });

    // Outputs
    new cdk.CfnOutput(this, 'DbInstanceId', {
      value: this.dbInstance.instanceIdentifier,
      description: 'RDS instance ID',
      exportName: `${props.environment}-DbInstanceId`,
    });

    new cdk.CfnOutput(this, 'DbInstanceEndpoint', {
      value: this.dbInstance.dbInstanceEndpointAddress,
      description: 'RDS instance endpoint',
      exportName: `${props.environment}-DbInstanceEndpoint`,
    });

    new cdk.CfnOutput(this, 'DbInstanceArn', {
      value: this.dbInstance.instanceArn,
      description: 'RDS instance ARN',
      exportName: `${props.environment}-DbInstanceArn`,
    });

    new cdk.CfnOutput(this, 'DbSecurityGroupId', {
      value: this.securityGroup.securityGroupId,
      description: 'RDS security group ID',
      exportName: `${props.environment}-DbSecurityGroupId`,
    });
  }
}
