import * as cdk from 'aws-cdk-lib';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';

export interface Route53ConstructProps {
  domainName: string;
  createHostedZone: boolean;
  hostedZoneId?: string;
  cloudfrontDistribution: cloudfront.IDistribution;
  bastionPublicIp: string;
  environment: string;
}

export class Route53Construct extends Construct {
  public readonly hostedZone: route53.IHostedZone;

  constructor(scope: Construct, id: string, props: Route53ConstructProps) {
    super(scope, id);

    // Get or create hosted zone
    if (props.createHostedZone) {
      this.hostedZone = new route53.PublicHostedZone(this, 'HostedZone', {
        zoneName: props.domainName,
        comment: `Hosted zone for ${props.domainName}`,
      });
    } else if (props.hostedZoneId) {
      this.hostedZone = route53.HostedZone.fromHostedZoneAttributes(this, 'HostedZone', {
        hostedZoneId: props.hostedZoneId,
        zoneName: props.domainName,
      });
    } else {
      throw new Error('Either createHostedZone must be true or hostedZoneId must be provided');
    }

    // Create A record for CloudFront distribution
    new route53.ARecord(this, 'CloudFrontARecord', {
      zone: this.hostedZone,
      recordName: `cdn.${props.domainName}`,
      target: route53.RecordTarget.fromAlias(
        new targets.CloudFrontTarget(props.cloudfrontDistribution)
      ),
      comment: 'CloudFront CDN alias',
    });

    // Create AAAA record for CloudFront distribution (IPv6)
    new route53.AaaaRecord(this, 'CloudFrontAAAARecord', {
      zone: this.hostedZone,
      recordName: `cdn.${props.domainName}`,
      target: route53.RecordTarget.fromAlias(
        new targets.CloudFrontTarget(props.cloudfrontDistribution)
      ),
      comment: 'CloudFront CDN alias (IPv6)',
    });

    // Create A record for Bastion host
    new route53.ARecord(this, 'BastionARecord', {
      zone: this.hostedZone,
      recordName: `bastion.${props.domainName}`,
      target: route53.RecordTarget.fromIpAddresses(props.bastionPublicIp),
      ttl: cdk.Duration.minutes(5),
      comment: 'Bastion host',
    });

    // Environment-specific records
    if (props.environment === 'dev') {
      // Dev-specific records
      // API record (example - update with actual API gateway if needed)
      new route53.CnameRecord(this, 'ApiRecord', {
        zone: this.hostedZone,
        recordName: `api.${props.domainName}`,
        domainName: `api-dev.example.internal`, // Update with actual API endpoint
        ttl: cdk.Duration.minutes(5),
        comment: 'API endpoint',
      });

      // MX record for email (example)
      new route53.MxRecord(this, 'MxRecord', {
        zone: this.hostedZone,
        recordName: props.domainName,
        values: [
          {
            priority: 10,
            hostName: 'mail.example.com',
          },
        ],
        ttl: cdk.Duration.hours(1),
      });
    } else if (props.environment === 'prod') {
      // Prod-specific records
      // WWW CNAME
      new route53.CnameRecord(this, 'WwwRecord', {
        zone: this.hostedZone,
        recordName: `www.${props.domainName}`,
        domainName: props.domainName,
        ttl: cdk.Duration.hours(1),
        comment: 'WWW redirect',
      });

      // Primary and backup MX records
      new route53.MxRecord(this, 'MxRecord', {
        zone: this.hostedZone,
        recordName: props.domainName,
        values: [
          {
            priority: 10,
            hostName: 'mail.example.com',
          },
          {
            priority: 20,
            hostName: 'mail-backup.example.com',
          },
        ],
        ttl: cdk.Duration.hours(1),
      });

      // CAA records for certificate authority authorization
      new route53.CaaRecord(this, 'CaaRecordAmazon', {
        zone: this.hostedZone,
        recordName: props.domainName,
        values: [
          {
            flag: 0,
            tag: route53.CaaTag.ISSUE,
            value: 'amazon.com',
          },
        ],
        ttl: cdk.Duration.hours(1),
      });

      new route53.CaaRecord(this, 'CaaRecordLetsEncrypt', {
        zone: this.hostedZone,
        recordName: props.domainName,
        values: [
          {
            flag: 0,
            tag: route53.CaaTag.ISSUE,
            value: 'letsencrypt.org',
          },
        ],
        ttl: cdk.Duration.hours(1),
      });
    }

    // Outputs
    new cdk.CfnOutput(this, 'HostedZoneId', {
      value: this.hostedZone.hostedZoneId,
      description: 'Route53 Hosted Zone ID',
      exportName: `${props.environment}-HostedZoneId`,
    });

    new cdk.CfnOutput(this, 'NameServers', {
      value: cdk.Fn.join(',', this.hostedZone.hostedZoneNameServers || []),
      description: 'Name servers for the hosted zone',
      exportName: `${props.environment}-NameServers`,
    });

    new cdk.CfnOutput(this, 'CloudFrontRecordFqdn', {
      value: `cdn.${props.domainName}`,
      description: 'CloudFront record FQDN',
      exportName: `${props.environment}-CloudFrontFqdn`,
    });

    new cdk.CfnOutput(this, 'BastionRecordFqdn', {
      value: `bastion.${props.domainName}`,
      description: 'Bastion record FQDN',
      exportName: `${props.environment}-BastionFqdn`,
    });
  }
}
