import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export interface BastionConstructProps {
  vpc: ec2.IVpc;
  instanceType: string;
  allowedCidrs: string[];
  keyName?: string;
  environment: string;
}

export class BastionConstruct extends Construct {
  public readonly instance: ec2.Instance;
  public readonly elasticIp: ec2.CfnEIP;
  public readonly securityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: BastionConstructProps) {
    super(scope, id);

    // Create security group for bastion
    this.securityGroup = new ec2.SecurityGroup(this, 'BastionSecurityGroup', {
      vpc: props.vpc,
      description: 'Security group for bastion host',
      allowAllOutbound: true,
    });

    // Add SSH ingress rules
    props.allowedCidrs.forEach((cidr, index) => {
      this.securityGroup.addIngressRule(
        ec2.Peer.ipv4(cidr),
        ec2.Port.tcp(22),
        `Allow SSH from ${cidr}`
      );
    });

    // Add HTTP ingress
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(80),
      'HTTP'
    );

    // Add HTTPS ingress
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(443),
      'HTTPS'
    );

    // Add MySQL/Aurora ingress
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(3306),
      'MySQL/Aurora'
    );

    // Add PostgreSQL ingress
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(5432),
      'PostgreSQL'
    );

    // Add Redis ingress
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(6379),
      'Redis'
    );

    // Add custom app port ingress
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(8080),
      'Custom app port'
    );

    // Create IAM role for bastion with SSM support
    const bastionRole = new iam.Role(this, 'BastionRole', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMManagedInstanceCore'),
      ],
    });

    // User data to enable SSM agent
    const userData = ec2.UserData.forLinux();
    userData.addCommands(
      'yum install -y amazon-ssm-agent',
      'systemctl enable amazon-ssm-agent',
      'systemctl start amazon-ssm-agent'
    );

    // Get the latest Amazon Linux 2 ARM64 AMI
    const ami = ec2.MachineImage.latestAmazonLinux2({
      cpuType: ec2.AmazonLinuxCpuType.ARM_64,
    });

    // Create bastion instance
    this.instance = new ec2.Instance(this, 'BastionInstance', {
      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      instanceType: new ec2.InstanceType(props.instanceType),
      machineImage: ami,
      securityGroup: this.securityGroup,
      role: bastionRole,
      keyName: props.keyName,
      userData: userData,
      blockDevices: [
        {
          deviceName: '/dev/xvda',
          volume: ec2.BlockDeviceVolume.ebs(20, {
            volumeType: ec2.EbsDeviceVolumeType.GP3,
            encrypted: true,
          }),
        },
      ],
      requireImdsv2: true,
    });

    // Enable instance metadata tags
    const cfnInstance = this.instance.node.defaultChild as ec2.CfnInstance;
    cfnInstance.addPropertyOverride('MetadataOptions.InstanceMetadataTags', 'enabled');

    // Allocate and associate Elastic IP
    this.elasticIp = new ec2.CfnEIP(this, 'BastionEIP', {
      domain: 'vpc',
      instanceId: this.instance.instanceId,
    });

    // Tag the instance
    cdk.Tags.of(this.instance).add('Name', `${props.environment}-bastion`);

    // Outputs
    new cdk.CfnOutput(this, 'BastionInstanceId', {
      value: this.instance.instanceId,
      description: 'Bastion Instance ID',
      exportName: `${props.environment}-BastionInstanceId`,
    });

    new cdk.CfnOutput(this, 'BastionPublicIp', {
      value: this.elasticIp.ref,
      description: 'Bastion Public IP',
      exportName: `${props.environment}-BastionPublicIp`,
    });

    new cdk.CfnOutput(this, 'BastionPrivateIp', {
      value: this.instance.instancePrivateIp,
      description: 'Bastion Private IP',
      exportName: `${props.environment}-BastionPrivateIp`,
    });

    new cdk.CfnOutput(this, 'BastionSecurityGroupId', {
      value: this.securityGroup.securityGroupId,
      description: 'Bastion Security Group ID',
      exportName: `${props.environment}-BastionSecurityGroupId`,
    });

    // Output SSM connection command
    new cdk.CfnOutput(this, 'SSMConnectCommand', {
      value: `aws ssm start-session --target ${this.instance.instanceId}`,
      description: 'Command to connect via SSM Session Manager',
    });
  }
}
