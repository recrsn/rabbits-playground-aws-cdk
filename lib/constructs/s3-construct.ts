import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import { Construct } from 'constructs';

export interface S3ConstructProps {
  staticBucketName: string;
  userBucketName: string;
  enableVersioning: boolean;
  enableLifecycleRules: boolean;
  environment: string;
  domainName: string;
}

export class S3Construct extends Construct {
  public readonly staticBucket: s3.Bucket;
  public readonly userBucket: s3.Bucket;
  public readonly cloudfrontOai: cloudfront.OriginAccessIdentity;

  constructor(scope: Construct, id: string, props: S3ConstructProps) {
    super(scope, id);

    // Create CloudFront Origin Access Identity
    this.cloudfrontOai = new cloudfront.OriginAccessIdentity(this, 'CloudFrontOAI', {
      comment: `OAI for ${props.staticBucketName}`,
    });

    // CORS rules for dev/prod
    const isDev = props.environment === 'dev';
    const staticBucketCors: s3.CorsRule[] = [
      {
        allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.HEAD],
        allowedOrigins: isDev
          ? ['http://localhost:3000', `https://${props.domainName}`]
          : [`https://${props.domainName}`, `https://www.${props.domainName}`],
        allowedHeaders: ['*'],
        maxAge: 3000,
      },
    ];

    const userBucketCors: s3.CorsRule[] = [
      {
        allowedMethods: [
          s3.HttpMethods.GET,
          s3.HttpMethods.PUT,
          s3.HttpMethods.POST,
          s3.HttpMethods.DELETE,
          s3.HttpMethods.HEAD,
        ],
        allowedOrigins: isDev
          ? ['http://localhost:3000', `https://${props.domainName}`]
          : [`https://${props.domainName}`, `https://www.${props.domainName}`],
        allowedHeaders: ['*'],
        exposedHeaders: ['ETag'],
        maxAge: 3000,
      },
    ];

    // Create static content bucket
    this.staticBucket = new s3.Bucket(this, 'StaticBucket', {
      bucketName: props.staticBucketName,
      blockPublicAccess: new s3.BlockPublicAccess({
        blockPublicAcls: false,
        blockPublicPolicy: false,
        ignorePublicAcls: false,
        restrictPublicBuckets: false,
      }),
      versioned: props.enableVersioning,
      cors: staticBucketCors,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      autoDeleteObjects: false,
    });

    // Grant CloudFront OAI read access to static bucket
    this.staticBucket.grantRead(this.cloudfrontOai);

    // Create user content bucket
    this.userBucket = new s3.Bucket(this, 'UserBucket', {
      bucketName: props.userBucketName,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      versioned: props.enableVersioning,
      cors: userBucketCors,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      autoDeleteObjects: false,
      lifecycleRules: props.enableLifecycleRules
        ? [
            // Cleanup incomplete multipart uploads
            {
              id: 'CleanupMultipartUploads',
              abortIncompleteMultipartUploadAfter: cdk.Duration.days(7),
              enabled: true,
            },
            // Transition to Standard-IA after 90 days
            {
              id: 'TransitionToIA',
              transitions: [
                {
                  storageClass: s3.StorageClass.INFREQUENT_ACCESS,
                  transitionAfter: cdk.Duration.days(90),
                },
              ],
              enabled: true,
            },
            // Transition to Glacier after 180 days
            {
              id: 'TransitionToGlacier',
              transitions: [
                {
                  storageClass: s3.StorageClass.GLACIER,
                  transitionAfter: cdk.Duration.days(180),
                },
              ],
              enabled: true,
            },
          ]
        : undefined,
    });

    // Outputs
    new cdk.CfnOutput(this, 'StaticBucketName', {
      value: this.staticBucket.bucketName,
      description: 'Static Content Bucket Name',
      exportName: `${props.environment}-StaticBucketName`,
    });

    new cdk.CfnOutput(this, 'StaticBucketArn', {
      value: this.staticBucket.bucketArn,
      description: 'Static Content Bucket ARN',
      exportName: `${props.environment}-StaticBucketArn`,
    });

    new cdk.CfnOutput(this, 'UserBucketName', {
      value: this.userBucket.bucketName,
      description: 'User Content Bucket Name',
      exportName: `${props.environment}-UserBucketName`,
    });

    new cdk.CfnOutput(this, 'UserBucketArn', {
      value: this.userBucket.bucketArn,
      description: 'User Content Bucket ARN',
      exportName: `${props.environment}-UserBucketArn`,
    });

    new cdk.CfnOutput(this, 'CloudFrontOAIId', {
      value: this.cloudfrontOai.originAccessIdentityId,
      description: 'CloudFront OAI ID',
      exportName: `${props.environment}-CloudFrontOAIId`,
    });

    new cdk.CfnOutput(this, 'StaticBucketRegionalDomainName', {
      value: this.staticBucket.bucketRegionalDomainName,
      description: 'Static Bucket Regional Domain Name',
      exportName: `${props.environment}-StaticBucketRegionalDomainName`,
    });
  }
}
